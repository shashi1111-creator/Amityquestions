const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema({
    text: {
        type: String,
        required: [true, 'Question text is required'],
        trim: true,
        minlength: [10, 'Question must be at least 10 characters long'],
        maxlength: [1000, 'Question cannot exceed 1000 characters']
    },
    author: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    votes: {
        type: Number,
        default: 0
    },
    upvoters: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    downvoters: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }]
}, {
    timestamps: true
});

// Index for better query performance
questionSchema.index({ createdAt: -1 });
questionSchema.index({ author: 1, createdAt: -1 });

// Virtual for vote count (can be calculated, but we store it for performance)
questionSchema.methods.calculateVotes = function() {
    return (this.upvoters.length * 5) - (this.downvoters.length * 2);
};

module.exports = mongoose.model('Question', questionSchema);