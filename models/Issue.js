const mongoose = require('mongoose');

const IssueSchema = new mongoose.Schema({
  reporterName: { type: String, required: true },
  wardNumber: { type: String, required: true }, 
  imageUrl: { type: String, required: true },
  aiCategory: { type: String }, 
  aiSeverity: { type: String }, 
  votes: [{ type: String }], 
  status: { type: String, default: 'Pending', enum: ['Pending', 'In Progress', 'Resolved'] },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Issue', IssueSchema);