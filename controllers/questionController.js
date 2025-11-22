const Question = require('../models/Question');
const User = require('../models/User');

// Get all questions with author details
exports.getQuestions = async (req, res) => {
    try {
        const questions = await Question.find()
            .populate('author', 'username points')
            .sort({ createdAt: -1 });

        res.json({
            message: 'Questions retrieved successfully',
            questions: questions.map(q => ({
                id: q._id,
                text: q.text,
                author: {
                    id: q.author._id,
                    username: q.author.username,
                    points: q.author.points
                },
                votes: q.votes,
                upvoters: q.upvoters,
                downvoters: q.downvoters,
                createdAt: q.createdAt,
                updatedAt: q.updatedAt
            }))
        });
    } catch (error) {
        console.error('Get questions error:', error);
        res.status(500).json({ message: 'Server error retrieving questions' });
    }
};

// Create new question
exports.createQuestion = async (req, res) => {
    try {
        const { text } = req.body;

        const question = new Question({
            text,
            author: req.user._id
        });

        await question.save();

        // Update user's questions count
        await User.findByIdAndUpdate(req.user._id, {
            $inc: { questionsAsked: 1 }
        });

        // Update user points
        const user = await User.findById(req.user._id);
        await user.updatePoints();

        // Populate author for response
        await question.populate('author', 'username points');

        res.status(201).json({
            message: 'Question created successfully',
            question: {
                id: question._id,
                text: question.text,
                author: {
                    id: question.author._id,
                    username: question.author.username,
                    points: question.author.points
                },
                votes: question.votes,
                createdAt: question.createdAt
            }
        });
    } catch (error) {
        console.error('Create question error:', error);
        
        if (error.name === 'ValidationError') {
            const messages = Object.values(error.errors).map(err => err.message);
            return res.status(400).json({ message: messages.join(', ') });
        }
        
        res.status(500).json({ message: 'Server error creating question' });
    }
};

// Vote on a question
exports.vote = async (req, res) => {
    try {
        const { questionId } = req.params;
        const { type } = req.body; // 'up' or 'down'

        if (!['up', 'down'].includes(type)) {
            return res.status(400).json({ message: 'Invalid vote type' });
        }

        const question = await Question.findById(questionId);
        if (!question) {
            return res.status(404).json({ message: 'Question not found' });
        }

        // Check if user is the author
        if (question.author.toString() === req.user._id.toString()) {
            return res.status(400).json({ message: 'You cannot vote on your own question' });
        }

        const userId = req.user._id;
        let voteChange = 0;
        let userPointsChange = 0;

        if (type === 'up') {
            // Check if already upvoted
            if (question.upvoters.includes(userId)) {
                return res.status(400).json({ message: 'You have already upvoted this question' });
            }
            
            // Remove from downvoters if exists
            question.downvoters = question.downvoters.filter(id => id.toString() !== userId.toString());
            
            // Add to upvoters
            question.upvoters.push(userId);
            
            voteChange = 5;
            userPointsChange = 5;
        } else {
            // Check if already downvoted
            if (question.downvoters.includes(userId)) {
                return res.status(400).json({ message: 'You have already downvoted this question' });
            }
            
            // Remove from upvoters if exists
            question.upvoters = question.upvoters.filter(id => id.toString() !== userId.toString());
            
            // Add to downvoters
            question.downvoters.push(userId);
            
            voteChange = -2;
            userPointsChange = -2;
        }

        // Update question votes
        question.votes = question.calculateVotes();
        await question.save();

        // Update author's points
        const author = await User.findById(question.author);
        if (author) {
            author.votesReceived += userPointsChange;
            await author.updatePoints();
        }

        res.json({
            message: `Question ${type}voted successfully`,
            question: {
                id: question._id,
                votes: question.votes,
                upvoters: question.upvoters,
                downvoters: question.downvoters
            }
        });
    } catch (error) {
        console.error('Vote error:', error);
        res.status(500).json({ message: 'Server error processing vote' });
    }
};