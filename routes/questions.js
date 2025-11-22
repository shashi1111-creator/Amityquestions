const express = require('express');
const { getQuestions, createQuestion, vote } = require('../controllers/questionController');
const auth = require('../middleware/auth');

const router = express.Router();

// All question routes require authentication
router.use(auth);

// GET /api/questions - Get all questions
router.get('/', getQuestions);

// POST /api/questions - Create new question
router.post('/', createQuestion);

// POST /api/questions/:questionId/vote - Vote on question
router.post('/:questionId/vote', vote);

module.exports = router;