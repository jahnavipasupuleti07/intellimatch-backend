# IntelliMatch – AI-Powered Resume Analyzer (Backend)

IntelliMatch is a backend-only REST API built with **Node.js**, **Express.js**, **SQLite**, and the official **Google Gemini API** (`@google/genai`). It extracts text from PDF resumes, evaluates candidate profiles, matches resumes against job descriptions, identifies skill gaps, recommends resume improvements, generates tailored interview questions, and stores analysis history in SQLite.

---

## Core Features

1. **Resume Upload & PDF Processing**
   - Accepts `.pdf` uploads via `multipart/form-data`.
   - Validates MIME type, `.pdf` extension, file size limits, and `%PDF-` magic bytes.
   - Extracts and normalizes text using `pdf-parse` v2 and persists resume records in SQLite.
2. **AI Resume Analysis**
   - Identifies technical skills, soft skills, education, work experience, candidate summary, and improvement suggestions via Google Gemini.
3. **Job Description Matching**
   - Compares a resume against a target job description and returns a `0–100` match percentage, fit level, matching skills, missing skills, and recommendations.
4. **Skill Gap Analysis**
   - Highlights skills to improve (with priority levels), missing critical skills, suggested technologies, and practical learning areas.
5. **Resume Improvement Suggestions**
   - Generates actionable content rewrites, structure recommendations, missing ATS keywords, and formatting tips.
6. **Interview Preparation**
   - Generates tailored technical and HR/behavioral interview questions with topics, difficulty, rationale, and key answer points.
7. **Analysis History**
   - Persists all AI analysis results in SQLite with filtering, pagination, single-record retrieval, and deletion.

---

## Technology Stack

- **Runtime:** Node.js (`>= 20.0.0`)
- **Framework:** Express.js v5
- **Language:** JavaScript (CommonJS)
- **Database:** SQLite (`better-sqlite3`)
- **AI Integration:** Official Google Gen AI SDK (`@google/genai`)
- **PDF Parsing:** `pdf-parse` v2
- **Security & Middleware:** `helmet`, `cors`, `multer`, `morgan`, `dotenv`
- **Testing:** Node.js built-in test runner (`node --test`), `supertest`, `pdfkit`, and Postman

---

## Project Architecture

```text
Backend/
├── server.js                                  # Application entrypoint, DB init, HTTP server & graceful shutdown
├── package.json                               # Dependencies and npm scripts
├── .env.example                               # Template for environment variables
├── .gitignore                                 # Excludes .env, node_modules, SQLite DBs, and logs
├── README.md                                  # Project & API documentation
├── postman/
│   ├── IntelliMatch.postman_collection.json   # Ready-to-import Postman collection
│   └── IntelliMatch.postman_environment.json  # Local Postman environment variables
├── src/
│   ├── app.js                                 # Express app configuration, global middleware & route mounting
│   ├── config/
│   │   └── env.js                             # Environment variable loading and defaults
│   ├── database/
│   │   └── db.js                              # SQLite connection manager and schema initialization
│   ├── middleware/
│   │   ├── uploadMiddleware.js                # Multer memory upload, PDF type/size validation
│   │   └── errorMiddleware.js                 # 404 handler and centralized JSON error responder
│   ├── controllers/
│   │   ├── healthController.js                # API & database health check controller
│   │   ├── resumeController.js                # Resume upload, list, get, and delete handlers
│   │   └── analysisController.js              # AI analysis & history CRUD handlers
│   ├── services/
│   │   ├── pdfService.js                      # PDF magic-byte check & pdf-parse v2 text extraction
│   │   ├── geminiService.js                   # Official Google Gemini structured-JSON integration
│   │   ├── resumeService.js                   # SQLite CRUD operations for resumes
│   │   └── analysisService.js                 # SQLite CRUD operations for analysis history
│   ├── routes/
│   │   ├── index.js                           # Aggregates all API routes under /api
│   │   ├── healthRoutes.js                    # /api/health routes
│   │   ├── resumeRoutes.js                    # /api/resumes routes
│   │   └── analysisRoutes.js                  # /api/analyses routes
│   └── utils/
│       ├── appError.js                        # Custom operational HTTP error class
│       ├── responseFormatter.js               # Standardized JSON success/error response helpers
│       └── validators.js                      # Input validation helpers (IDs, text, pagination, PDF header)
└── tests/
    └── api.test.js                            # Automated integration & validation test suite
```

---

## Installation & Setup

### 1. Clone the repository

```bash
git clone https://github.com/<your-username>/intellimatch-backend.git
cd intellimatch-backend
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Copy `.env.example` to `.env` and add your Google Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey):

```bash
cp .env.example .env
```

Edit `.env`:

```env
PORT=5000
NODE_ENV=development
GEMINI_API_KEY=your_actual_gemini_api_key
GEMINI_MODEL=gemini-flash-latest
DB_PATH=./data/intellimatch.db
MAX_FILE_SIZE_MB=5
```

> **Security Note:** Never commit `.env` or hardcode `GEMINI_API_KEY` in source files. `.gitignore` automatically prevents `.env` and database files from being tracked by Git.

### 4. Start the server

```bash
# Development mode (auto-reload with nodemon)
npm run dev

# Production mode
npm start
```

The server starts on `http://localhost:5000` by default.

---

## Running Automated Tests

```bash
npm test
```

The test suite uses an in-memory SQLite database (`:memory:`), verifies PDF upload validation (missing files, wrong MIME types, spoofed extensions, oversized payloads, real PDF extraction), input validation, API key redaction, and database persistence/deletion.

---

## Testing with Postman

1. Open Postman.
2. Import [`postman/IntelliMatch.postman_collection.json`](./postman/IntelliMatch.postman_collection.json) and [`postman/IntelliMatch.postman_environment.json`](./postman/IntelliMatch.postman_environment.json).
3. Select the **IntelliMatch Local** environment.
4. Run **Upload Resume (PDF)** and attach a `.pdf` file in the `Body -> form-data -> resume` field. The test script automatically stores `resumeId` in the environment.
5. Run any AI endpoint (**Analyze Resume**, **Match Job Description**, **Skill Gap Analysis**, **Resume Improvement Suggestions**, **Generate Interview Questions**), then inspect **Get Analysis History**, **Get Analysis By ID**, and **Delete Analysis By ID**.

---

## REST API Documentation

All responses follow a consistent JSON envelope:

**Success:**
```json
{
  "success": true,
  "message": "Descriptive status message",
  "data": {}
}
```

**Error:**
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error description"
  }
}
```

### 1. Health Check
- **GET** `/api/health`
- **Response (`200 OK`):**
```json
{
  "success": true,
  "message": "IntelliMatch API is healthy.",
  "data": {
    "status": "ok",
    "environment": "development",
    "database": "connected",
    "geminiConfigured": true,
    "geminiModel": "gemini-flash-latest",
    "uptimeSeconds": 42
  }
}
```

### 2. Upload Resume (PDF)
- **POST** `/api/resumes/upload`
- **Content-Type:** `multipart/form-data`
- **Form Field:** `resume` (`.pdf` file, max `MAX_FILE_SIZE_MB` MB)
- **Example (`curl`):**
```bash
curl -X POST http://localhost:5000/api/resumes/upload \
  -F "resume=@./sample-resume.pdf"
```
- **Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Resume uploaded and processed successfully.",
  "data": {
    "id": 1,
    "originalFilename": "sample-resume.pdf",
    "mimeType": "application/pdf",
    "fileSizeBytes": 48210,
    "pageCount": 1,
    "characterCount": 1840,
    "textPreview": "Jane Doe Backend Software Engineer...",
    "createdAt": "2026-12-02 10:15:00",
    "extractedText": "Jane Doe Backend Software Engineer..."
  }
}
```

### 3. List & Manage Resumes
- **GET** `/api/resumes?limit=20&offset=0` — List uploaded resumes (`200 OK`).
- **GET** `/api/resumes/:id` — Get a specific resume and its extracted text (`200 OK` / `404`).
- **DELETE** `/api/resumes/:id` — Delete a resume and its cascade-linked analyses (`200 OK` / `404`).

### 4. AI Resume Analysis
- **POST** `/api/analyses/resume`
- **Request Body** (provide `resumeId` OR `resumeText`):
```json
{
  "resumeId": 1
}
```
- **Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Resume analysis completed successfully.",
  "data": {
    "id": 1,
    "resumeId": 1,
    "resumeFilename": "sample-resume.pdf",
    "analysisType": "resume_analysis",
    "jobTitle": null,
    "matchPercentage": null,
    "modelUsed": "gemini-flash-latest",
    "result": {
      "candidateSummary": "Backend developer with 3+ years of Node.js and SQL experience.",
      "technicalSkills": ["Node.js", "Express.js", "SQLite", "Docker"],
      "softSkills": ["Problem Solving", "Team Collaboration"],
      "education": [
        {
          "degree": "B.Tech in Computer Science",
          "institution": "ABC University",
          "period": "2019 - 2023",
          "details": "Graduated with honors"
        }
      ],
      "experience": [
        {
          "role": "Backend Developer",
          "company": "Acme Tech",
          "duration": "2023 - Present",
          "highlights": ["Designed REST APIs serving 50k+ daily requests"]
        }
      ],
      "improvementSuggestions": {
        "contentImprovements": ["Quantify API latency and uptime metrics."],
        "structureImprovements": ["Place technical skills above education."],
        "impactTips": ["Start bullet points with strong action verbs."]
      }
    },
    "createdAt": "2026-12-02 10:16:12",
    "jobDescription": null
  }
}
```

### 5. Job Description Matching
- **POST** `/api/analyses/match`
- **Request Body:**
```json
{
  "resumeId": 1,
  "jobTitle": "Backend Node.js Engineer",
  "jobDescription": "Seeking a Backend Engineer skilled in Node.js, Express.js, SQL databases, Docker, Kubernetes, and automated testing."
}
```
- **Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Job description matching completed successfully.",
  "data": {
    "id": 2,
    "resumeId": 1,
    "resumeFilename": "sample-resume.pdf",
    "analysisType": "job_match",
    "jobTitle": "Backend Node.js Engineer",
    "matchPercentage": 80,
    "modelUsed": "gemini-flash-latest",
    "result": {
      "matchPercentage": 80,
      "fitLevel": "Strong Match",
      "overallAssessment": "Strong alignment on Node.js, Express, and SQL; missing Kubernetes experience.",
      "matchingSkills": ["Node.js", "Express.js", "SQLite", "Docker"],
      "missingSkills": ["Kubernetes"],
      "relevantExperienceHighlights": ["Designed REST APIs serving 50k+ daily requests"],
      "recommendations": ["Gain hands-on experience deploying Node.js services with Kubernetes."]
    },
    "createdAt": "2026-12-02 10:17:05",
    "jobDescription": "Seeking a Backend Engineer skilled in Node.js, Express.js, SQL databases, Docker, Kubernetes, and automated testing."
  }
}
```

### 6. Skill Gap Analysis
- **POST** `/api/analyses/skill-gap`
- **Request Body:** `{ "resumeId": 1, "jobTitle": "...", "jobDescription": "..." }`
- **Response (`201 Created`):** Returns `gapSummary`, `skillsToImprove` (with priority, currentLevel, targetLevel, reason), `missingCriticalSkills`, `suggestedTechnologies`, and `learningAreas` with recommended topics and project ideas.

### 7. Resume Improvement Suggestions
- **POST** `/api/analyses/improvements`
- **Request Body:** `{ "resumeId": 1, "jobTitle": "...", "jobDescription": "..." }` (`jobTitle` and `jobDescription` are optional)
- **Response (`201 Created`):** Returns `overallScoreOutOf10`, `executiveFeedback`, `contentImprovements` (with `exampleRewrite`), `structureImprovements`, `missingKeywords`, and `formattingAndAtsTips`.

### 8. Interview Question Generation
- **POST** `/api/analyses/interview-questions`
- **Request Body:**
```json
{
  "resumeId": 1,
  "jobTitle": "Backend Node.js Engineer",
  "jobDescription": "Seeking a Backend Engineer skilled in Node.js, Express.js, SQL databases, Docker, and automated testing.",
  "questionCount": 8
}
```
- **Response (`201 Created`):** Returns `preparationOverview`, `technicalQuestions` (question, topic, difficulty, whyAsked, keyAnswerPoints), and `hrAndBehavioralQuestions` (question, competency, whyAsked, keyAnswerPoints).

### 9. Analysis History Retrieval & Deletion
- **GET** `/api/analyses` — List analysis history (`?type=job_match&resumeId=1&limit=20&offset=0`).
  - Allowed `type` values: `resume_analysis`, `job_match`, `skill_gap`, `resume_improvement`, `interview_prep`.
- **GET** `/api/analyses/:id` — Retrieve full details for a single analysis record (`200 OK` / `404`).
- **DELETE** `/api/analyses/:id` — Delete an analysis record by ID (`200 OK` / `404`).

---

## HTTP Status Codes

| Status | Meaning |
| --- | --- |
| `200` | Request succeeded (`GET`, `DELETE`) |
| `201` | Resource created (`POST` upload / AI analysis) |
| `400` | Validation error, invalid ID, malformed JSON, or invalid file type |
| `404` | Route, resume, or analysis record not found |
| `413` | Uploaded PDF exceeds `MAX_FILE_SIZE_MB` |
| `422` | Encrypted PDF or PDF with no extractable text |
| `429` | Gemini API rate limit / quota exceeded |
| `502` | Upstream Gemini API error |
| `503` | `GEMINI_API_KEY` not configured on the server |
