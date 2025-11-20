// Global Error Handler
window.onerror = function(message, source, lineno, colno, error) {
    console.error('Global error:', message, 'at', source, 'line', lineno);
    // Optional: Report to analytics
    return false;
};

console.log('✅ Error handler initialized');
