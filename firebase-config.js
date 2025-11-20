// ===== FIREBASE CONFIGURATION =====
(function() {
    // Initialize Firebase if not already done
    if (!firebase.apps.length) {
        firebase.initializeApp({
            apiKey: "AIzaSyCdec8qpb4Ff53MgoiPrXbPjCiJeQEVPUU",
            authDomain: "luaquest-c63ed.firebaseapp.com",
            projectId: "luaquest-c63ed",
            storageBucket: "luaquest-c63ed.firebasestorage.app",
            messagingSenderId: "493510886932",
            appId: "1:493510886932:web:40b8bfa968932344668901"
        });

        // Use Firebase Functions directly (CORS is auto-handled by .onCall)
        if (firebase.functions) {
            firebase.functions();
        }
        console.log('🔥 Firebase initialized from config');
    } else {
        console.log('🔥 Firebase already initialized');
    }

    // Use global instance
    const auth = firebase.auth();
    const db = firebase.firestore();
    const googleProvider = new firebase.auth.GoogleAuthProvider();

    // Define wrapper functions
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

    // Expose everything to window.firebaseConfig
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

    console.log('✅ Firebase Config loaded');
})();
