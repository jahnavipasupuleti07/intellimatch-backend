const { GoogleGenAI } = require('@google/genai');
const config = require('../config/env');
const AppError = require('../utils/appError');

let cachedClient = null;
let cachedApiKey = null;

const SYSTEM_INSTRUCTION = [
  'You are IntelliMatch, an expert technical recruiter, career coach, and ATS resume evaluator.',
  'Always ground your analysis strictly in the provided resume text and job description.',
  'Do not fabricate candidate experience, degrees, or companies that are not present in the resume.',
  'Return clear, actionable, structured JSON matching the requested schema.',
].join(' ');

const SCHEMAS = {
  resumeAnalysis: {
    type: 'object',
    properties: {
      candidateSummary: { type: 'string' },
      technicalSkills: { type: 'array', items: { type: 'string' } },
      softSkills: { type: 'array', items: { type: 'string' } },
      education: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            degree: { type: 'string' },
            institution: { type: 'string' },
            period: { type: 'string' },
            details: { type: 'string' },
          },
          required: ['degree', 'institution', 'period', 'details'],
        },
      },
      experience: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            role: { type: 'string' },
            company: { type: 'string' },
            duration: { type: 'string' },
            highlights: { type: 'array', items: { type: 'string' } },
          },
          required: ['role', 'company', 'duration', 'highlights'],
        },
      },
      improvementSuggestions: {
        type: 'object',
        properties: {
          contentImprovements: { type: 'array', items: { type: 'string' } },
          structureImprovements: { type: 'array', items: { type: 'string' } },
          impactTips: { type: 'array', items: { type: 'string' } },
        },
        required: ['contentImprovements', 'structureImprovements', 'impactTips'],
      },
    },
    required: [
      'candidateSummary',
      'technicalSkills',
      'softSkills',
      'education',
      'experience',
      'improvementSuggestions',
    ],
  },

  jobMatch: {
    type: 'object',
    properties: {
      matchPercentage: { type: 'integer', minimum: 0, maximum: 100 },
      fitLevel: {
        type: 'string',
        enum: ['Strong Match', 'Good Match', 'Moderate Match', 'Weak Match'],
      },
      overallAssessment: { type: 'string' },
      matchingSkills: { type: 'array', items: { type: 'string' } },
      missingSkills: { type: 'array', items: { type: 'string' } },
      relevantExperienceHighlights: { type: 'array', items: { type: 'string' } },
      recommendations: { type: 'array', items: { type: 'string' } },
    },
    required: [
      'matchPercentage',
      'fitLevel',
      'overallAssessment',
      'matchingSkills',
      'missingSkills',
      'relevantExperienceHighlights',
      'recommendations',
    ],
  },

  skillGap: {
    type: 'object',
    properties: {
      gapSummary: { type: 'string' },
      skillsToImprove: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            skill: { type: 'string' },
            priority: { type: 'string', enum: ['High', 'Medium', 'Low'] },
            currentLevel: { type: 'string' },
            targetLevel: { type: 'string' },
            reason: { type: 'string' },
          },
          required: ['skill', 'priority', 'currentLevel', 'targetLevel', 'reason'],
        },
      },
      missingCriticalSkills: { type: 'array', items: { type: 'string' } },
      suggestedTechnologies: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            category: { type: 'string' },
            whyRelevant: { type: 'string' },
          },
          required: ['name', 'category', 'whyRelevant'],
        },
      },
      learningAreas: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            area: { type: 'string' },
            recommendedTopics: { type: 'array', items: { type: 'string' } },
            suggestedProjectIdea: { type: 'string' },
          },
          required: ['area', 'recommendedTopics', 'suggestedProjectIdea'],
        },
      },
    },
    required: [
      'gapSummary',
      'skillsToImprove',
      'missingCriticalSkills',
      'suggestedTechnologies',
      'learningAreas',
    ],
  },

  resumeImprovement: {
    type: 'object',
    properties: {
      overallScoreOutOf10: { type: 'number', minimum: 1, maximum: 10 },
      executiveFeedback: { type: 'string' },
      contentImprovements: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            section: { type: 'string' },
            issue: { type: 'string' },
            recommendation: { type: 'string' },
            exampleRewrite: { type: 'string' },
          },
          required: ['section', 'issue', 'recommendation', 'exampleRewrite'],
        },
      },
      structureImprovements: { type: 'array', items: { type: 'string' } },
      missingKeywords: { type: 'array', items: { type: 'string' } },
      formattingAndAtsTips: { type: 'array', items: { type: 'string' } },
    },
    required: [
      'overallScoreOutOf10',
      'executiveFeedback',
      'contentImprovements',
      'structureImprovements',
      'missingKeywords',
      'formattingAndAtsTips',
    ],
  },

  interviewPrep: {
    type: 'object',
    properties: {
      preparationOverview: { type: 'string' },
      technicalQuestions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            question: { type: 'string' },
            topic: { type: 'string' },
            difficulty: { type: 'string', enum: ['Easy', 'Medium', 'Hard'] },
            whyAsked: { type: 'string' },
            keyAnswerPoints: { type: 'array', items: { type: 'string' } },
          },
          required: ['question', 'topic', 'difficulty', 'whyAsked', 'keyAnswerPoints'],
        },
      },
      hrAndBehavioralQuestions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            question: { type: 'string' },
            competency: { type: 'string' },
            whyAsked: { type: 'string' },
            keyAnswerPoints: { type: 'array', items: { type: 'string' } },
          },
          required: ['question', 'competency', 'whyAsked', 'keyAnswerPoints'],
        },
      },
    },
    required: ['preparationOverview', 'technicalQuestions', 'hrAndBehavioralQuestions'],
  },
};

/**
 * Checks whether a Gemini API key is configured.
 * @returns {boolean}
 */
function isGeminiConfigured() {
  return Boolean(
    config.geminiApiKey && config.geminiApiKey !== 'your_gemini_api_key_here'
  );
}

/**
 * Returns a configured GoogleGenAI client instance.
 * @returns {GoogleGenAI}
 */
function getGeminiClient() {
  if (!isGeminiConfigured()) {
    throw new AppError(
      'Google Gemini API key is not configured. Please set GEMINI_API_KEY in your .env file.',
      503,
      'GEMINI_NOT_CONFIGURED'
    );
  }

  if (!cachedClient || cachedApiKey !== config.geminiApiKey) {
    cachedClient = new GoogleGenAI({ apiKey: config.geminiApiKey });
    cachedApiKey = config.geminiApiKey;
  }

  return cachedClient;
}

/**
 * Redacts any sensitive API key string from upstream error messages.
 * @param {string} rawMessage
 * @returns {string}
 */
function sanitizeErrorMessage(rawMessage) {
  if (!rawMessage) {
    return 'Unknown Gemini API error';
  }
  let sanitized = String(rawMessage);
  if (config.geminiApiKey) {
    sanitized = sanitized.split(config.geminiApiKey).join('[REDACTED]');
  }
  return sanitized.replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED]');
}

/**
 * Parses a JSON string returned by Gemini, stripping optional markdown fences.
 * @param {string} rawText
 * @returns {unknown}
 */
function parseGeminiJsonResponse(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new AppError('Gemini API returned an empty response.', 502, 'EMPTY_AI_RESPONSE');
  }

  const trimmed = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(trimmed);
  } catch {
    throw new AppError(
      'Gemini API returned a response that could not be parsed as valid JSON.',
      502,
      'INVALID_AI_JSON_RESPONSE'
    );
  }
}

/**
 * Executes a structured JSON generation call against the Google Gemini API.
 * @param {string} prompt
 * @param {object} responseJsonSchema
 * @returns {Promise<{ modelUsed: string, result: any }>}
 */
async function generateStructuredJson(prompt, responseJsonSchema) {
  const ai = getGeminiClient();
  const model = config.geminiModel;

  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseJsonSchema,
      },
    });

    const parsedResult = parseGeminiJsonResponse(response.text);
    return {
      modelUsed: model,
      result: parsedResult,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }

    const status = Number(error?.status || error?.statusCode);
    const safeMessage = sanitizeErrorMessage(error?.message);

    if (status === 401 || status === 403 || /API[_ ]KEY|permission|unauthorized/i.test(safeMessage)) {
      throw new AppError(
        'Gemini API authentication failed. Please verify your GEMINI_API_KEY configuration.',
        502,
        'GEMINI_AUTH_ERROR'
      );
    }

    if (status === 429 || /quota|rate limit|resource exhausted/i.test(safeMessage)) {
      throw new AppError(
        'Gemini API rate limit or quota exceeded. Please try again later.',
        429,
        'GEMINI_RATE_LIMIT'
      );
    }

    throw new AppError(
      `Gemini AI request failed: ${safeMessage}`,
      502,
      'GEMINI_API_ERROR'
    );
  }
}

/**
 * Analyzes a resume to extract skills, education, experience, profile summary, and improvement tips.
 * @param {string} resumeText
 */
async function analyzeResume(resumeText) {
  const prompt = [
    'Analyze the following resume and extract structured candidate information along with practical improvement suggestions.',
    '',
    'RESUME TEXT:',
    resumeText,
  ].join('\n');

  return generateStructuredJson(prompt, SCHEMAS.resumeAnalysis);
}

/**
 * Compares a resume against a job description and calculates match percentage and skill overlap.
 * @param {string} resumeText
 * @param {string} jobDescription
 * @param {string | null} [jobTitle]
 */
async function matchJobDescription(resumeText, jobDescription, jobTitle = null) {
  const prompt = [
    'Evaluate how well the candidate resume matches the target job description.',
    'Calculate a realistic matchPercentage from 0 to 100 based on required skills, experience level, and domain alignment.',
    jobTitle ? `TARGET JOB TITLE: ${jobTitle}` : '',
    '',
    'JOB DESCRIPTION:',
    jobDescription,
    '',
    'RESUME TEXT:',
    resumeText,
  ]
    .filter(Boolean)
    .join('\n');

  const response = await generateStructuredJson(prompt, SCHEMAS.jobMatch);
  const clampedScore = Math.max(0, Math.min(100, Math.round(response.result.matchPercentage)));
  response.result.matchPercentage = clampedScore;
  return response;
}

/**
 * Performs a detailed skill gap analysis and recommends technologies and learning areas.
 * @param {string} resumeText
 * @param {string} jobDescription
 * @param {string | null} [jobTitle]
 */
async function analyzeSkillGaps(resumeText, jobDescription, jobTitle = null) {
  const prompt = [
    'Perform a thorough skill gap analysis comparing the candidate resume against the target role requirements.',
    'Identify skills the candidate needs to improve, missing critical skills, relevant technologies to learn, and structured learning areas with practical project ideas.',
    jobTitle ? `TARGET JOB TITLE: ${jobTitle}` : '',
    '',
    'JOB DESCRIPTION:',
    jobDescription,
    '',
    'RESUME TEXT:',
    resumeText,
  ]
    .filter(Boolean)
    .join('\n');

  return generateStructuredJson(prompt, SCHEMAS.skillGap);
}

/**
 * Generates actionable resume content, structure, and ATS improvement recommendations.
 * @param {string} resumeText
 * @param {string | null} [jobDescription]
 * @param {string | null} [jobTitle]
 */
async function suggestResumeImprovements(resumeText, jobDescription = null, jobTitle = null) {
  const prompt = [
    'Review the following resume and provide concrete, high-impact recommendations to improve content, structure, clarity, quantified achievements, and ATS compatibility.',
    jobTitle ? `TARGET JOB TITLE: ${jobTitle}` : '',
    jobDescription ? `\nTARGET JOB DESCRIPTION (tailor suggestions to this role):\n${jobDescription}` : '',
    '',
    'RESUME TEXT:',
    resumeText,
  ]
    .filter(Boolean)
    .join('\n');

  return generateStructuredJson(prompt, SCHEMAS.resumeImprovement);
}

/**
 * Generates tailored technical and HR/behavioral interview questions based on resume and job description.
 * @param {string} resumeText
 * @param {string} jobDescription
 * @param {string | null} [jobTitle]
 * @param {number} [questionCount=10]
 */
async function generateInterviewQuestions(
  resumeText,
  jobDescription,
  jobTitle = null,
  questionCount = 10
) {
  const techCount = Math.ceil(questionCount * 0.6);
  const hrCount = Math.max(1, questionCount - techCount);

  const prompt = [
    `Generate exactly ${techCount} technical interview questions and ${hrCount} HR/behavioral interview questions tailored to this candidate's resume and the target job description.`,
    'Ensure questions probe both strengths claimed in the resume and potential gaps relative to the job description.',
    jobTitle ? `TARGET JOB TITLE: ${jobTitle}` : '',
    '',
    'JOB DESCRIPTION:',
    jobDescription,
    '',
    'RESUME TEXT:',
    resumeText,
  ]
    .filter(Boolean)
    .join('\n');

  return generateStructuredJson(prompt, SCHEMAS.interviewPrep);
}

module.exports = {
  isGeminiConfigured,
  analyzeResume,
  matchJobDescription,
  analyzeSkillGaps,
  suggestResumeImprovements,
  generateInterviewQuestions,
  parseGeminiJsonResponse,
  sanitizeErrorMessage,
};
