const express = require('express');
const { handleResumeUpload } = require('../middleware/uploadMiddleware');
const {
  uploadResume,
  getResumes,
  getResume,
  removeResume,
} = require('../controllers/resumeController');

const router = express.Router();

router.post('/upload', handleResumeUpload, uploadResume);
router.get('/', getResumes);
router.get('/:id', getResume);
router.delete('/:id', removeResume);

module.exports = router;
