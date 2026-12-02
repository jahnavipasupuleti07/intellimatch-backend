const express = require('express');
const healthRoutes = require('./healthRoutes');
const resumeRoutes = require('./resumeRoutes');
const analysisRoutes = require('./analysisRoutes');

const router = express.Router();

router.use('/health', healthRoutes);
router.use('/resumes', resumeRoutes);
router.use('/analyses', analysisRoutes);

module.exports = router;
