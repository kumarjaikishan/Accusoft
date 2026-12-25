const mongoose = require('mongoose');
const Todo = require('../modals/todo_schema');
const asyncHandler = require('../utils/asyncHandler');
const { ApiError } = require('../utils/apierror');

/**
 * Get all todos for authenticated user with filters & search
 */
const getTodos = asyncHandler(async (req, res) => {
    const userId = req.userid;
    const { status, priority, search } = req.query;

    const filter = { userid: userId };

    if (status === 'completed') {
        filter.completed = true;
    } else if (status === 'pending') {
        filter.completed = false;
    }

    if (priority && priority !== 'all') {
        filter.priority = priority.toUpperCase();
    }

    if (search && search.trim()) {
        filter.$or = [
            { title: { $regex: search.trim(), $options: 'i' } },
            { description: { $regex: search.trim(), $options: 'i' } },
            { tags: { $in: [new RegExp(search.trim(), 'i')] } }
        ];
    }

    const [todos, statsResult] = await Promise.all([
        Todo.find(filter).sort({ completed: 1, dueDate: 1, createdAt: -1 }).lean(),
        Todo.aggregate([
            { $match: { userid: new mongoose.Types.ObjectId(userId) } },
            {
                $group: {
                    _id: null,
                    total: { $sum: 1 },
                    completed: { $sum: { $cond: ['$completed', 1, 0] } },
                    pending: { $sum: { $cond: ['$completed', 0, 1] } },
                    urgent: {
                        $sum: {
                            $cond: [
                                { $and: [{ $eq: ['$completed', false] }, { $eq: ['$priority', 'URGENT'] }] },
                                1,
                                0
                            ]
                        }
                    }
                }
            }
        ])
    ]);

    const s = statsResult[0];
    const stats = {
        total: s?.total || 0,
        completed: s?.completed || 0,
        pending: s?.pending || 0,
        urgent: s?.urgent || 0
    };

    res.status(200).json({
        success: true,
        stats,
        todos
    });
});

/**
 * Create a new todo
 */
const createTodo = asyncHandler(async (req, res) => {
    const userId = req.userid;
    const { title, description, priority, dueDate, tags } = req.body;

    if (!title || !title.trim()) {
        throw new ApiError(400, 'Title is required');
    }

    const todo = await Todo.create({
        userid: userId,
        title: title.trim(),
        description: description?.trim() || '',
        priority: priority || 'MEDIUM',
        dueDate: dueDate ? new Date(dueDate) : null,
        tags: Array.isArray(tags) ? tags.map(t => t.trim()).filter(Boolean) : []
    });

    res.status(201).json({
        success: true,
        message: 'Task created successfully',
        todo
    });
});

/**
 * Update todo details
 */
const updateTodo = asyncHandler(async (req, res) => {
    const userId = req.userid;
    const { id } = req.params;
    const { title, description, priority, dueDate, tags, completed } = req.body;

    const updateData = {};
    if (title !== undefined) updateData.title = title.trim();
    if (description !== undefined) updateData.description = description.trim();
    if (priority !== undefined) updateData.priority = priority;
    if (dueDate !== undefined) updateData.dueDate = dueDate ? new Date(dueDate) : null;
    if (tags !== undefined) updateData.tags = Array.isArray(tags) ? tags.map(t => t.trim()).filter(Boolean) : [];
    if (completed !== undefined) updateData.completed = Boolean(completed);

    const updated = await Todo.findOneAndUpdate(
        { _id: id, userid: userId },
        updateData,
        { returnDocument: 'after' }
    );

    if (!updated) {
        throw new ApiError(404, 'Task not found');
    }

    res.status(200).json({
        success: true,
        message: 'Task updated successfully',
        todo: updated
    });
});

/**
 * Toggle todo completed status
 */
const toggleTodo = asyncHandler(async (req, res) => {
    const userId = req.userid;
    const { id } = req.params;

    const todo = await Todo.findOneAndUpdate(
        { _id: id, userid: userId },
        [{ $set: { completed: { $not: '$completed' } } }],
        { returnDocument: 'after' }
    );
    if (!todo) {
        throw new ApiError(404, 'Task not found');
    }

    res.status(200).json({
        success: true,
        message: todo.completed ? 'Task marked as completed' : 'Task marked as pending',
        todo
    });
});

/**
 * Delete todo
 */
const deleteTodo = asyncHandler(async (req, res) => {
    const userId = req.userid;
    const { id } = req.params;

    const deleted = await Todo.findOneAndDelete({ _id: id, userid: userId });
    if (!deleted) {
        throw new ApiError(404, 'Task not found');
    }

    res.status(200).json({
        success: true,
        message: 'Task deleted successfully'
    });
});

/**
 * Clear completed todos in bulk
 */
const clearCompletedTodos = asyncHandler(async (req, res) => {
    const userId = req.userid;

    const result = await Todo.deleteMany({ userid: userId, completed: true });

    res.status(200).json({
        success: true,
        message: `Cleared ${result.deletedCount} completed task(s)`
    });
});

module.exports = {
    getTodos,
    createTodo,
    updateTodo,
    toggleTodo,
    deleteTodo,
    clearCompletedTodos
};
