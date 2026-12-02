const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const PDFDocument = require('pdfkit');

// Configure isolated test environment before importing app modules
process.env.NODE_ENV = 'test';
process.env.DB_PATH = ':memory:';
process.env.GEMINI_API_KEY = '';

const config = require('../src/config/env');
const { initDatabase, getDb, closeDb } = require('../src/database/db');
const geminiService = require('../src/services/geminiService');
const app = require('../src/app');

/**
 * Generates an in-memory PDF buffer containing the given text using pdfkit.
 * @param {string} text
 * @returns {Promise<Buffer>}
 */
function createSamplePdfBuffer(text) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument();
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.fontSize(12).text(text);
    doc.end();
  });
}

describe('IntelliMatch Backend API', () => {
  before(() => {
    initDatabase(':memory:');
  });

  after(() => {
    closeDb();
  });

  beforeEach(() => {
    const db = getDb();
    db.exec('DELETE FROM analyses; DELETE FROM resumes;');
    config.geminiApiKey = '';
  });

  describe('Health & Routing', () => {
    it('GET / returns API metadata', async () => {
      const res = await request(app).get('/');
      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.name, 'IntelliMatch');
    });

    it('GET /api/health returns database and configuration status', async () => {
      const res = await request(app).get('/api/health');
      assert.equal(res.status, 200);
      assert.equal(res.body.success, true);
      assert.equal(res.body.data.database, 'connected');
      assert.equal(res.body.data.geminiConfigured, false);
    });

    it('returns 404 JSON for unknown routes', async () => {
      const res = await request(app).get('/api/non-existent');
      assert.equal(res.status, 404);
      assert.equal(res.body.success, false);
      assert.equal(res.body.error.code, 'ROUTE_NOT_FOUND');
    });
  });

  describe('Resume Upload & Management', () => {
    it('rejects upload when no file is provided', async () => {
      const res = await request(app).post('/api/resumes/upload');
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'FILE_REQUIRED');
    });

    it('rejects non-PDF files', async () => {
      const res = await request(app)
        .post('/api/resumes/upload')
        .attach('resume', Buffer.from('plain text resume'), {
          filename: 'resume.txt',
          contentType: 'text/plain',
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'INVALID_FILE_TYPE');
    });

    it('rejects spoofed .pdf files without PDF magic bytes', async () => {
      const res = await request(app)
        .post('/api/resumes/upload')
        .attach('resume', Buffer.from('Not actually a PDF file'), {
          filename: 'fake.pdf',
          contentType: 'application/pdf',
        });

      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'INVALID_PDF_FILE');
    });

    it('rejects files exceeding max upload size with 413', async () => {
      const oversizedBuffer = Buffer.alloc(config.maxFileSizeBytes + 1024, 0x41);
      oversizedBuffer.write('%PDF-1.4', 0, 'ascii');

      const res = await request(app)
        .post('/api/resumes/upload')
        .attach('resume', oversizedBuffer, {
          filename: 'huge-resume.pdf',
          contentType: 'application/pdf',
        });

      assert.equal(res.status, 413);
      assert.equal(res.body.error.code, 'FILE_TOO_LARGE');
    });

    it('uploads a valid PDF resume, extracts text, lists, retrieves, and deletes it', async () => {
      const sampleText =
        'Jane Doe - Senior Backend Engineer. Skills: Node.js, Express, SQLite, PostgreSQL, Docker, REST APIs. 5 years of experience building scalable backend services.';
      const pdfBuffer = await createSamplePdfBuffer(sampleText);

      const uploadRes = await request(app)
        .post('/api/resumes/upload')
        .attach('resume', pdfBuffer, {
          filename: 'jane-doe-resume.pdf',
          contentType: 'application/pdf',
        });

      assert.equal(uploadRes.status, 201);
      assert.equal(uploadRes.body.success, true);
      assert.equal(uploadRes.body.data.originalFilename, 'jane-doe-resume.pdf');
      assert.ok(uploadRes.body.data.extractedText.includes('Jane Doe'));
      assert.ok(uploadRes.body.data.characterCount >= 30);

      const resumeId = uploadRes.body.data.id;

      const listRes = await request(app).get('/api/resumes');
      assert.equal(listRes.status, 200);
      assert.equal(listRes.body.meta.total, 1);
      assert.equal(listRes.body.data[0].id, resumeId);

      const getRes = await request(app).get(`/api/resumes/${resumeId}`);
      assert.equal(getRes.status, 200);
      assert.ok(getRes.body.data.extractedText.includes('Node.js'));

      const delRes = await request(app).delete(`/api/resumes/${resumeId}`);
      assert.equal(delRes.status, 200);
      assert.equal(delRes.body.data.deletedId, resumeId);

      const afterDeleteRes = await request(app).get(`/api/resumes/${resumeId}`);
      assert.equal(afterDeleteRes.status, 404);
    });

    it('validates invalid resume ID params', async () => {
      const res = await request(app).get('/api/resumes/abc');
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'INVALID_ID');
    });
  });

  describe('AI Analysis Validation & Security', () => {
    it('returns 503 when Gemini API key is not configured', async () => {
      const res = await request(app)
        .post('/api/analyses/resume')
        .send({
          resumeText:
            'John Smith - Software Developer with 4 years experience in JavaScript, Node.js, Express, and SQL databases.',
        });

      assert.equal(res.status, 503);
      assert.equal(res.body.error.code, 'GEMINI_NOT_CONFIGURED');
    });

    it('validates missing resumeId/resumeText and short jobDescription', async () => {
      const missingResumeRes = await request(app).post('/api/analyses/resume').send({});
      assert.equal(missingResumeRes.status, 400);

      const shortJdRes = await request(app).post('/api/analyses/match').send({
        resumeText: 'Experienced Node.js developer with Express and SQLite skills.',
        jobDescription: 'Too short',
      });
      assert.equal(shortJdRes.status, 400);
      assert.equal(shortJdRes.body.error.code, 'VALIDATION_ERROR');

      const invalidQCountRes = await request(app)
        .post('/api/analyses/interview-questions')
        .send({
          resumeText: 'Experienced Node.js developer with Express and SQLite skills.',
          jobDescription:
            'Looking for a backend developer skilled in Node.js, Express, SQLite, and REST APIs.',
          questionCount: 99,
        });
      assert.equal(invalidQCountRes.status, 400);
    });

    it('redacts sensitive API keys from upstream error messages', () => {
      config.geminiApiKey = 'AIzaFakeSecretKey1234567890abcdef';
      const sanitized = geminiService.sanitizeErrorMessage(
        'Request failed with key AIzaFakeSecretKey1234567890abcdef on endpoint'
      );
      assert.ok(!sanitized.includes('AIzaFakeSecretKey1234567890abcdef'));
      assert.ok(sanitized.includes('[REDACTED]'));
    });
  });

  describe('AI Endpoints Persistence & Analysis History (Mocked Gemini Service)', () => {
    it('stores analyses in SQLite, supports filtering, retrieval, and deletion', async (t) => {
      const pdfBuffer = await createSamplePdfBuffer(
        'Alex Rivera - Full Stack Node.js Developer. Experience with Express, SQLite, Docker, and Git.'
      );
      const uploadRes = await request(app)
        .post('/api/resumes/upload')
        .attach('resume', pdfBuffer, {
          filename: 'alex-rivera.pdf',
          contentType: 'application/pdf',
        });
      const resumeId = uploadRes.body.data.id;

      t.mock.method(geminiService, 'analyzeResume', async () => ({
        modelUsed: 'gemini-flash-latest',
        result: {
          candidateSummary: 'Backend-focused Node.js developer.',
          technicalSkills: ['Node.js', 'Express', 'SQLite'],
          softSkills: ['Communication'],
          education: [],
          experience: [],
          improvementSuggestions: {
            contentImprovements: ['Add measurable impact metrics.'],
            structureImprovements: ['Group skills by category.'],
            impactTips: ['Highlight API latency improvements.'],
          },
        },
      }));

      t.mock.method(geminiService, 'matchJobDescription', async () => ({
        modelUsed: 'gemini-flash-latest',
        result: {
          matchPercentage: 82,
          fitLevel: 'Strong Match',
          overallAssessment: 'Strong backend alignment.',
          matchingSkills: ['Node.js', 'Express', 'SQLite'],
          missingSkills: ['Kubernetes'],
          relevantExperienceHighlights: ['Built Express REST APIs'],
          recommendations: ['Add container orchestration experience.'],
        },
      }));

      t.mock.method(geminiService, 'analyzeSkillGaps', async () => ({
        modelUsed: 'gemini-flash-latest',
        result: {
          gapSummary: 'Need Kubernetes and CI/CD automation.',
          skillsToImprove: [
            {
              skill: 'Kubernetes',
              priority: 'High',
              currentLevel: 'None',
              targetLevel: 'Intermediate',
              reason: 'Required for deployment orchestration.',
            },
          ],
          missingCriticalSkills: ['Kubernetes'],
          suggestedTechnologies: [
            {
              name: 'Kubernetes',
              category: 'DevOps',
              whyRelevant: 'Listed as a core requirement.',
            },
          ],
          learningAreas: [
            {
              area: 'Container Orchestration',
              recommendedTopics: ['Pods', 'Deployments', 'Services'],
              suggestedProjectIdea: 'Deploy a Node.js + SQLite API on minikube.',
            },
          ],
        },
      }));

      t.mock.method(geminiService, 'suggestResumeImprovements', async () => ({
        modelUsed: 'gemini-flash-latest',
        result: {
          overallScoreOutOf10: 7.5,
          executiveFeedback: 'Solid technical foundation; quantify achievements.',
          contentImprovements: [
            {
              section: 'Experience',
              issue: 'Missing metrics',
              recommendation: 'Add latency/throughput numbers.',
              exampleRewrite: 'Reduced REST API p95 latency by 35% using query indexing.',
            },
          ],
          structureImprovements: ['Place technical skills near the top.'],
          missingKeywords: ['CI/CD', 'OpenAPI'],
          formattingAndAtsTips: ['Use standard section headings.'],
        },
      }));

      t.mock.method(geminiService, 'generateInterviewQuestions', async () => ({
        modelUsed: 'gemini-flash-latest',
        result: {
          preparationOverview: 'Focus on Node.js event loop, SQL indexing, and ownership.',
          technicalQuestions: [
            {
              question: 'How do you handle file upload validation safely in Express?',
              topic: 'Backend Security',
              difficulty: 'Medium',
              whyAsked: 'Tests practical API security knowledge.',
              keyAnswerPoints: ['MIME check', 'Size limits', 'Magic bytes inspection'],
            },
          ],
          hrAndBehavioralQuestions: [
            {
              question: 'Tell me about a time you resolved a production bug under pressure.',
              competency: 'Problem Solving',
              whyAsked: 'Evaluates ownership and communication.',
              keyAnswerPoints: ['Root cause analysis', 'Mitigation', 'Postmortem'],
            },
          ],
        },
      }));

      const jd =
        'Seeking a Backend Engineer experienced in Node.js, Express, SQLite, Docker, and Kubernetes for REST API development.';

      const r1 = await request(app).post('/api/analyses/resume').send({ resumeId });
      assert.equal(r1.status, 201);
      assert.equal(r1.body.data.analysisType, 'resume_analysis');

      const r2 = await request(app).post('/api/analyses/match').send({
        resumeId,
        jobTitle: 'Backend Engineer',
        jobDescription: jd,
      });
      assert.equal(r2.status, 201);
      assert.equal(r2.body.data.matchPercentage, 82);

      const r3 = await request(app).post('/api/analyses/skill-gap').send({
        resumeId,
        jobDescription: jd,
      });
      assert.equal(r3.status, 201);
      assert.equal(r3.body.data.analysisType, 'skill_gap');

      const r4 = await request(app).post('/api/analyses/improvements').send({
        resumeId,
        jobDescription: jd,
      });
      assert.equal(r4.status, 201);
      assert.equal(r4.body.data.analysisType, 'resume_improvement');

      const r5 = await request(app).post('/api/analyses/interview-questions').send({
        resumeId,
        jobDescription: jd,
        questionCount: 6,
      });
      assert.equal(r5.status, 201);
      assert.equal(r5.body.data.analysisType, 'interview_prep');

      // Retrieve all history
      const historyAll = await request(app).get('/api/analyses');
      assert.equal(historyAll.status, 200);
      assert.equal(historyAll.body.meta.total, 5);

      // Filter by type
      const historyMatch = await request(app).get('/api/analyses?type=job_match');
      assert.equal(historyMatch.status, 200);
      assert.equal(historyMatch.body.meta.total, 1);
      assert.equal(historyMatch.body.data[0].matchPercentage, 82);

      // Retrieve single analysis
      const singleRes = await request(app).get(`/api/analyses/${r2.body.data.id}`);
      assert.equal(singleRes.status, 200);
      assert.equal(singleRes.body.data.result.fitLevel, 'Strong Match');

      // Delete single analysis
      const delRes = await request(app).delete(`/api/analyses/${r2.body.data.id}`);
      assert.equal(delRes.status, 200);
      assert.equal(delRes.body.data.deletedId, r2.body.data.id);

      const getDeleted = await request(app).get(`/api/analyses/${r2.body.data.id}`);
      assert.equal(getDeleted.status, 404);
    });
  });
});
