// ===== SYSTEM DATA STATE =====
// This file is loaded first to ensure global state availability

window.playerData = {
    gems: 0,
    streak: 0,
    lastActivityDate: null,
    isPremium: false,
    subscriptionStartDate: null,
    subscriptionEndDate: null,
    subscriptionCancelled: false, // New field
    currentChapter: null,
    currentLesson: null,
    currentStep: 0,
    completedLessons: {},
    billingPeriod: 'monthly',
    language: 'en', // 'fr' or 'en'
    puzzleSolution: [],
    puzzleShuffled: [],
    maxStepReached: 0
};

// Initialize curriculum placeholder
window.curriculum = {};

console.log('✅ State initialized');
