const User = require('../models/User');

// Get leaderboard
exports.getLeaderboard = async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 10;
        
        const users = await User.find()
            .select('username points questionsAsked votesReceived')
            .sort({ points: -1 })
            .limit(limit);

        res.json({
            message: 'Leaderboard retrieved successfully',
            leaderboard: users.map((user, index) => ({
                rank: index + 1,
                username: user.username,
                points: user.points,
                questionsAsked: user.questionsAsked,
                votesReceived: user.votesReceived
            }))
        });
    } catch (error) {
        console.error('Get leaderboard error:', error);
        res.status(500).json({ message: 'Server error retrieving leaderboard' });
    }
};