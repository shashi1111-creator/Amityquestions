const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');

const app = express();

// Middleware
app.use(cors({
    origin: ['http://localhost:8080', 'http://127.0.0.1:8080', 'http://localhost:5500'],
    credentials: true
}));
app.use(express.json());

// Data storage file
const DATA_FILE = path.join(__dirname, 'data.json');

// In-memory storage
let users = [];
let questions = [];
let userId = 1;
let questionId = 1;

const JWT_SECRET = 'amityquestions-secret-key-2024';

// Load data from file
function loadData() {
    try {
        if (fs.existsSync(DATA_FILE)) {
            const data = fs.readFileSync(DATA_FILE, 'utf8');
            const parsed = JSON.parse(data);
            users = parsed.users || [];
            questions = parsed.questions || [];
            userId = parsed.userId || 1;
            questionId = parsed.questionId || 1;
            console.log('✅ Data loaded from file');
        }
    } catch (error) {
        console.log('📝 No existing data found, starting fresh');
    }
}

// Save data to file
function saveData() {
    try {
        const data = {
            users,
            questions,
            userId,
            questionId
        };
        fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
        console.log('💾 Data saved to file');
    } catch (error) {
        console.error('❌ Error saving data:', error);
    }
}

// Load data on server start
loadData();

// Auth Middleware
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ message: 'Access token required' });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ message: 'Invalid or expired token' });
        }
        req.user = user;
        next();
    });
};

// Auth Routes
app.post('/api/auth/register', async (req, res) => {
    try {
        const { username, password } = req.body;
        
        console.log('📍 Registration attempt:', username);
        
        if (!username || !password) {
            return res.status(400).json({ message: 'Username and password required' });
        }
        
        if (username.length < 3) {
            return res.status(400).json({ message: 'Username must be at least 3 characters long' });
        }
        
        if (password.length < 6) {
            return res.status(400).json({ message: 'Password must be at least 6 characters long' });
        }
        
        // Check if user exists
        if (users.find(u => u.username === username)) {
            return res.status(400).json({ message: 'Username already exists' });
        }
        
        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);
        
        // Create user
        const user = {
            id: userId++,
            username: username.trim(),
            password: hashedPassword,
            points: 0,
            questionsAsked: 0,
            votesReceived: 0
        };
        
        users.push(user);
        saveData(); // Save data after registration
        
        // Generate token
        const token = jwt.sign({ 
            userId: user.id, 
            username: user.username 
        }, JWT_SECRET, { expiresIn: '7d' });
        
        console.log('✅ User registered:', username);
        
        res.status(201).json({
            message: 'User registered successfully',
            token,
            user: {
                id: user.id,
                username: user.username,
                points: user.points
            }
        });
        
    } catch (error) {
        console.error('❌ Registration error:', error);
        res.status(500).json({ message: 'Server error during registration' });
    }
});

app.post('/api/auth/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        
        console.log('📍 Login attempt:', username);
        
        if (!username || !password) {
            return res.status(400).json({ message: 'Username and password required' });
        }
        
        // Find user
        const user = users.find(u => u.username === username);
        if (!user) {
            console.log('❌ User not found:', username);
            return res.status(400).json({ message: 'Invalid credentials' });
        }
        
        // Check password
        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            console.log('❌ Invalid password for user:', username);
            return res.status(400).json({ message: 'Invalid credentials' });
        }
        
        // Generate token
        const token = jwt.sign({ 
            userId: user.id, 
            username: user.username 
        }, JWT_SECRET, { expiresIn: '7d' });
        
        console.log('✅ User logged in:', username);
        
        res.json({
            message: 'Login successful',
            token,
            user: {
                id: user.id,
                username: user.username,
                points: user.points
            }
        });
        
    } catch (error) {
        console.error('❌ Login error:', error);
        res.status(500).json({ message: 'Server error during login' });
    }
});

// Questions Routes
app.get('/api/questions', authenticateToken, (req, res) => {
    try {
        console.log('📍 Fetching questions for user:', req.user.username);
        
        const questionsWithAuthors = questions.map(q => {
            const author = users.find(u => u.id === q.authorId) || { 
                username: 'Unknown', 
                points: 0,
                id: 0
            };
            return {
                id: q.id,
                text: q.text,
                author: {
                    id: author.id,
                    username: author.username,
                    points: author.points
                },
                votes: q.votes,
                upvoters: q.upvoters,
                downvoters: q.downvoters,
                createdAt: q.createdAt,
                updatedAt: q.createdAt
            };
        });
        
        console.log(`✅ Sent ${questionsWithAuthors.length} questions`);
        
        res.json({
            message: 'Questions retrieved successfully',
            questions: questionsWithAuthors
        });
        
    } catch (error) {
        console.error('❌ Get questions error:', error);
        res.status(500).json({ message: 'Server error retrieving questions' });
    }
});

app.post('/api/questions', authenticateToken, (req, res) => {
    try {
        const { text } = req.body;
        
        console.log('📍 Question creation attempt by:', req.user.username);
        
        if (!text || text.trim().length < 10) {
            return res.status(400).json({ message: 'Question must be at least 10 characters long' });
        }
        
        if (text.trim().length > 1000) {
            return res.status(400).json({ message: 'Question cannot exceed 1000 characters' });
        }
        
        const question = {
            id: questionId++,
            text: text.trim(),
            authorId: req.user.userId,
            votes: 0,
            upvoters: [],
            downvoters: [],
            createdAt: new Date().toISOString()
        };
        
        questions.unshift(question); // Add to beginning
        
        // Update user's question count and points
        const user = users.find(u => u.id === req.user.userId);
        if (user) {
            user.questionsAsked += 1;
            user.points += 2; // Points for asking question
        }
        
        saveData(); // Save data after question creation
        
        console.log('✅ Question created by:', req.user.username);
        
        res.status(201).json({
            message: 'Question created successfully',
            question: {
                ...question,
                author: user
            }
        });
        
    } catch (error) {
        console.error('❌ Create question error:', error);
        res.status(500).json({ message: 'Server error creating question' });
    }
});

// Vote Route
app.post('/api/questions/:questionId/vote', authenticateToken, (req, res) => {
    try {
        const { questionId } = req.params;
        const { type } = req.body;
        
        console.log('📍 Vote attempt:', { 
            user: req.user.username, 
            questionId, 
            type 
        });
        
        if (!['up', 'down'].includes(type)) {
            return res.status(400).json({ message: 'Invalid vote type. Use "up" or "down"' });
        }
        
        const question = questions.find(q => q.id === parseInt(questionId));
        if (!question) {
            return res.status(404).json({ message: 'Question not found' });
        }
        
        // Check if user is the author
        if (question.authorId === req.user.userId) {
            return res.status(400).json({ message: 'You cannot vote on your own question' });
        }
        
        const userId = req.user.userId;
        let voteChange = 0;
        let userPointsChange = 0;

        if (type === 'up') {
            // Check if already upvoted
            if (question.upvoters.includes(userId)) {
                return res.status(400).json({ message: 'You have already upvoted this question' });
            }
            
            // Remove from downvoters if exists
            question.downvoters = question.downvoters.filter(id => id !== userId);
            
            // Add to upvoters
            if (!question.upvoters.includes(userId)) {
                question.upvoters.push(userId);
            }
            
            voteChange = 5;
            userPointsChange = 5;
        } else {
            // Check if already downvoted
            if (question.downvoters.includes(userId)) {
                return res.status(400).json({ message: 'You have already downvoted this question' });
            }
            
            // Remove from upvoters if exists
            question.upvoters = question.upvoters.filter(id => id !== userId);
            
            // Add to downvoters
            if (!question.downvoters.includes(userId)) {
                question.downvoters.push(userId);
            }
            
            voteChange = -2;
            userPointsChange = -2;
        }

        // Update question votes
        question.votes = (question.upvoters.length * 5) - (question.downvoters.length * 2);

        // Update author's points
        const author = users.find(u => u.id === question.authorId);
        if (author) {
            author.votesReceived += userPointsChange;
            author.points = (author.questionsAsked * 2) + author.votesReceived;
        }

        saveData(); // Save data after voting
        
        console.log(`✅ Question ${questionId} ${type}voted by user ${req.user.username}`);
        
        res.json({
            message: `Question ${type}voted successfully`,
            question: {
                id: question.id,
                votes: question.votes,
                upvoters: question.upvoters,
                downvoters: question.downvoters
            }
        });
        
    } catch (error) {
        console.error('❌ Vote error:', error);
        res.status(500).json({ message: 'Server error processing vote' });
    }
});

// Leaderboard Route
app.get('/api/leaderboard', authenticateToken, (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 10;
        
        console.log('📍 Fetching leaderboard');
        
        const leaderboard = users
            .sort((a, b) => b.points - a.points)
            .slice(0, limit)
            .map((user, index) => ({
                rank: index + 1,
                username: user.username,
                points: user.points,
                questionsAsked: user.questionsAsked,
                votesReceived: user.votesReceived
            }));
        
        console.log(`✅ Sent leaderboard with ${leaderboard.length} users`);
        
        res.json({
            message: 'Leaderboard retrieved successfully',
            leaderboard
        });
        
    } catch (error) {
        console.error('❌ Leaderboard error:', error);
        res.status(500).json({ message: 'Server error retrieving leaderboard' });
    }
});

// Get user profile
app.get('/api/auth/profile', authenticateToken, (req, res) => {
    try {
        const user = users.find(u => u.id === req.user.userId);
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }
        
        res.json({
            user: {
                id: user.id,
                username: user.username,
                points: user.points,
                questionsAsked: user.questionsAsked,
                votesReceived: user.votesReceived
            }
        });
    } catch (error) {
        console.error('❌ Profile error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'OK', 
        message: 'AmityQuestions API is running',
        timestamp: new Date().toISOString(),
        stats: {
            users: users.length,
            questions: questions.length
        }
    });
});

// Root endpoint
app.get('/', (req, res) => {
    res.json({ 
        message: '🚀 AmityQuestions Backend is running!',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
        endpoints: {
            auth: [
                'POST /api/auth/register',
                'POST /api/auth/login', 
                'GET /api/auth/profile'
            ],
            questions: [
                'GET /api/questions',
                'POST /api/questions', 
                'POST /api/questions/:id/vote'
            ],
            leaderboard: ['GET /api/leaderboard'],
            health: ['GET /api/health']
        }
    });
});

// 404 handler - FIXED VERSION (remove the problematic line)
app.use((req, res) => {
    res.status(404).json({ 
        message: 'API endpoint not found',
        availableEndpoints: [
            'POST /api/auth/register',
            'POST /api/auth/login',
            'GET /api/questions',
            'POST /api/questions',
            'POST /api/questions/:id/vote',
            'GET /api/leaderboard',
            'GET /api/health'
        ]
    });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log('='.repeat(60));
    console.log('🚀 AMITYQUESTIONS SERVER STARTED SUCCESSFULLY!');
    console.log('='.repeat(60));
    console.log(`📍 Server running on: http://localhost:${PORT}`);
    console.log(`✅ Health check: http://localhost:${PORT}/api/health`);
    console.log(`👥 Registered users: ${users.length}`);
    console.log(`❓ Questions in system: ${questions.length}`);
    console.log('💾 Data persistence: ENABLED');
    console.log('='.repeat(60));
    console.log('🎯 READY FOR REGISTRATION & LOGIN!');
    console.log('='.repeat(60));
});