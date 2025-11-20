// ✅ Use compat SDK to match index.html initialization
// This ensures auth state is shared between firebase-auth.js and app.js

// Firebase is already initialized in index.html - just use the global instance
const auth = firebase.auth();
const db = firebase.firestore();
const googleProvider = new firebase.auth.GoogleAuthProvider();

// Create wrapper functions that match the modular SDK API
const createUserWithEmailAndPassword = (auth, email, password) => {
    return auth.createUserWithEmailAndPassword(email, password);
};

const signInWithEmailAndPassword = (auth, email, password) => {
    return auth.signInWithEmailAndPassword(email, password);
};

const signOut = (auth) => {
    return auth.signOut();
};

const onAuthStateChanged = (auth, callback) => {
    return auth.onAuthStateChanged(callback);
};

const sendPasswordResetEmail = (auth, email) => {
    return auth.sendPasswordResetEmail(email);
};

const signInWithPopup = (auth, provider) => {
    return auth.signInWithPopup(provider);
};

const updateProfile = (user, profile) => {
    return user.updateProfile(profile);
};

const doc = (db, collection, docId) => {
    return db.collection(collection).doc(docId);
};

const getDoc = async (docRef) => {
    const snapshot = await docRef.get();
    return {
        exists: () => snapshot.exists,
        data: () => snapshot.data()
    };
};

const setDoc = (docRef, data, options) => {
    return docRef.set(data, options || {});
};

const updateDoc = (docRef, data) => {
    return docRef.update(data);
};

const deleteField = () => {
    return firebase.firestore.FieldValue.delete();
};

const onSnapshot = (docRef, onNext, onError) => {
    return docRef.onSnapshot(onNext, onError);
};

// Export for use in other files
export { 
    auth,
    db,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    sendPasswordResetEmail,
    googleProvider,
    signInWithPopup,
    updateProfile,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    deleteField,
    onSnapshot
};

// Also make available as window properties for compatibility
window.firebaseConfig = {
    auth,
    db,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    sendPasswordResetEmail,
    googleProvider,
    signInWithPopup,
    updateProfile,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    deleteField,
    onSnapshot
};
