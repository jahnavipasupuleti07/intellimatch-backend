const express = require('express');
const {
  analyzeResumeHandler,
  matchJobHandler,
  skillGapHandler,
  improveResumeHandler,
  interviewQuestionsHandler,
  getAnalysisHistory,
  getAnalysis,
  removeAnalysis,
} = require('../controllers/analysisController');

const router = express.Router();

// AI-powered analysis endpoints
router.post('/resume', analyzeResumeHandler);
router.post('/match', matchJobHandler);
router.post('/skill-gap', skillGapHandler);
router.post('/improvements', improveResumeHandler);
router.post('/interview-questions', interviewQuestionsHandler);

// Analysis history management endpoints
router.get('/', getAnalysisHistory);
router.get('/:id', getAnalysis);
router.delete('/:id', removeAnalysis);

module.exports = router;
