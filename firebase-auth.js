// ===== FIREBASE AUTH - VERSION 2.2 (FIXED) =====
(function() {
    console.log('🚀 FIREBASE-AUTH VERSION 2.2 LOADED - ' + new Date().toISOString());

    // ===== GLOBAL MESSAGE FUNCTION =====
    function showMessage(msg, type = 'info') {
        const box = document.getElementById('messageBox');
        if (!box) {
            console.warn('⚠️ messageBox not found, creating temporary alert');
            alert(msg);
            return;
        }

        // Set message text
        box.textContent = msg;
        box.className = 'message-box ' + type; // Add type as class (success, error, info)
        box.style.display = 'block';
        box.style.opacity = '1';

        // Auto-hide after delay
        setTimeout(() => {
            box.style.transition = 'opacity 0.5s ease-out';
            box.style.opacity = '0';

            setTimeout(() => {
                box.style.display = 'none';
            }, 500);
        }, 3000); // Longer delay for errors
    }

    // Get config from global scope (loaded by firebase-config.js)
    const {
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
    } = window.firebaseConfig;

    // ===== COMPATIBILITY LAYER =====
    // Old code might call updateSubscriptionDisplay - redirect it to the new function
    window.updateSubscriptionDisplay = function(userData) {
        if (typeof window.updateSubscriptionUIv2 === 'function') {
            window.updateSubscriptionUIv2(userData);
        }
    };

    // ===== STATE MANAGEMENT =====
    let currentUser = null;
    let firestoreUnsubscribe = null;
    const ADMIN_EMAILS = ['deleuxarnaud@gmail.com'];

    // ===== SYNC SUBSCRIPTION FROM STRIPE =====
    async function syncSubscriptionFromStripe(user) {
        try {
            console.log('🔄 Starting subscription sync from Stripe...');

            const userRef = doc(db, 'users', user.uid);
            const userSnap = await getDoc(userRef);

            if (!userSnap.exists()) {
                console.log('User document does not exist');
                return;
            }

            const userData = userSnap.data();

            // Only sync if user has a subscription
            if (!userData.stripeSubscriptionId || !userData.isPremium) {
                console.log('No active subscription to sync');
                return;
            }

            console.log('🔄 Calling Stripe sync function...');

            // Call Cloud Function to sync from Stripe
            const syncFunction = firebase.functions().httpsCallable('syncSubscriptionFromStripe');

            const result = await syncFunction();

            console.log('📦 Sync result:', result.data);

            if (result.data && result.data.success) {
                console.log('✅ Subscription synced:', result.data.subscriptionEndDate);

                // Update playerData directly
                if (typeof playerData !== 'undefined') {
                    if (result.data.subscriptionEndDate) playerData.subscriptionEndDate = result.data.subscriptionEndDate;
                    if (result.data.subscriptionCancelled !== undefined) playerData.subscriptionCancelled = result.data.subscriptionCancelled;

                    // Force UI update
                    if (typeof window.updateSubscriptionUIv2 === 'function') {
                        window.updateSubscriptionUIv2(playerData);
                    }
                }

                // Reload data
                await loadProgressFromFirestore(user);
            } else {
                console.warn('Sync failed:', result.data);
            }
        } catch (error) {
            console.error('❌ Error syncing subscription:', error);
        }
    }

    // ===== CLEANUP OLD FIELDS =====
    async function cleanupOldFields(user) {
        try {
            const userRef = doc(db, 'users', user.uid);
            await updateDoc(userRef, {
                isCancellingSubscription: deleteField(),
                language: deleteField(),
                streak: deleteField()
            });
        } catch (error) {
            console.error('❌ Error cleaning up old fields:', error);
        }
    }

    async function ensureAdminAccess(user) {
        if (!user || !user.email) return false;

        const normalizedEmail = user.email.toLowerCase();
        if (!ADMIN_EMAILS.includes(normalizedEmail)) return false;

        try {
            let tokenResult = await user.getIdTokenResult();
            if (tokenResult.claims && tokenResult.claims.admin) {
                return true;
            }

            const ensureAdminFunction = firebase.functions().httpsCallable('ensureAdminAccount');
            await ensureAdminFunction();

            await user.getIdToken(true);
            tokenResult = await user.getIdTokenResult();

            if (tokenResult.claims && tokenResult.claims.admin) {
                await loadProgressFromFirestore(user);
                if (typeof updateUpgradeButton === 'function') {
                    updateUpgradeButton();
                }
                if (typeof loadChapters === 'function') {
                    loadChapters();
                }
                return true;
            }
            return false;
        } catch (error) {
            console.warn('⚠️ Admin setup warning:', error.message);
            return false;
        }
    }

    // ===== AUTH STATE LISTENER =====
    onAuthStateChanged(auth, async (user) => {
        currentUser = user;
        if (user) {
            console.log('🔐 [onAuthStateChanged] User logged in:', user.email);

            let userDoc = await getDoc(doc(db, 'users', user.uid));

            if (!userDoc.exists()) {
                console.log('🆕 New user detected, initializing...');
                await initializeNewUser(user);
                userDoc = await getDoc(doc(db, 'users', user.uid));
            }

            // Handle Google user without password
            const userData = userDoc.exists() ? userDoc.data() : {};
            const hasPassword = userData.hasPassword || false;

            if (user.providerData && user.providerData.length > 0) {
                const providers = user.providerData.map(p => p.providerId);
                const isGoogleUser = providers.includes('google.com');
                const isEmailUser = providers.includes('password');

                if (isGoogleUser && !isEmailUser && !hasPassword) {
                    document.getElementById('loginScreen').style.display = 'none';
                    document.getElementById('signupScreen').style.display = 'none';
                    document.getElementById('mainApp').style.display = 'none';
                    document.getElementById('setPasswordAfterGoogleScreen').style.display = 'flex';
                    return;
                }
            }

            // Load progress
            await loadProgressFromFirestore(user);

            // Hide login screen, show app
            document.getElementById('loginScreen').style.display = 'none';
            document.getElementById('signupScreen').style.display = 'none';
            document.getElementById('setPasswordAfterGoogleScreen').style.display = 'none';
            document.getElementById('mainApp').style.display = 'block';

            const homePageContent = document.getElementById('homePageContent');
            if (homePageContent) {
                homePageContent.style.display = 'block';
                homePageContent.offsetHeight; // Trigger reflow
                homePageContent.classList.add('fade-in-up');
            }

            // Update UI
            document.querySelectorAll('.nav-link').forEach(link => link.classList.remove('active'));
            const navLinks = document.querySelectorAll('.nav-link');
            if (navLinks.length > 0) navLinks[0].classList.add('active');

            updateUserUI(user);

            if (typeof loadChapters === 'function') loadChapters();

            setTimeout(() => {
                if (typeof updateUpgradeButton === 'function') updateUpgradeButton();
            }, 100);

            setupSubscriptionListener(user);
            cleanupOldFields(user);
        } else {
            console.log('User logged out');

            if (firestoreUnsubscribe) {
                firestoreUnsubscribe();
                firestoreUnsubscribe = null;
            }

            document.getElementById('loginScreen').style.display = 'flex';
            document.getElementById('mainApp').style.display = 'none';
        }
    });

    // ===== SIGN UP WITH EMAIL/PASSWORD =====
    window.handleSignup = async function(event) {
        event.preventDefault();

        const name = document.getElementById('signupName').value;
        const email = document.getElementById('signupEmail').value;
        const password = document.getElementById('signupPassword').value;
        const confirmPassword = document.getElementById('signupConfirmPassword').value;
        const agreeTerms = document.getElementById('agreeTerms').checked;

        if (password !== confirmPassword) {
            showMessage('⚠️ Passwords do not match!', 'error');
            return;
        }

        if (!agreeTerms) {
            showMessage('⚠️ You must agree to the Terms of Service', 'error');
            return;
        }

        if (password.length < 8) {
            showMessage('⚠️ Password must be at least 8 characters', 'error');
            return;
        }

        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;

            await updateProfile(user, { displayName: name });
            showMessage('✅ Account created successfully!', 'success');
            initializeNewUser(user);

        } catch (error) {
            console.error('Signup error:', error);
            handleAuthError(error);
        }
    };

    // ===== LOGIN WITH EMAIL/PASSWORD =====
    window.handleLogin = async function(event) {
        event.preventDefault();

        const email = event.target[0].value;
        const password = event.target[1].value;

        try {
            await signInWithEmailAndPassword(auth, email, password);
            showMessage('✅ Logged in successfully!', 'success');
        } catch (error) {
            console.error('Login error:', error);
            if (error.code === 'auth/invalid-credential') {
                showMessage('⚠️ Invalid email or password.', 'error');
            } else if (error.code === 'auth/user-not-found') {
                showMessage('⚠️ No account found.', 'error');
            } else {
                handleAuthError(error);
            }
        }
    };

    // ===== LOGIN WITH GOOGLE =====
    window.handleGoogleSignIn = async function() {
        try {
            const result = await signInWithPopup(auth, googleProvider);
            const user = result.user;
            const isNewUser = result._tokenResponse?.isNewUser || false;

            if (isNewUser) {
                const initialData = {
                    gems: 0,
                    streak: 0,
                    lastActivityDate: new Date().toDateString(),
                    isPremium: false,
                    subscriptionStartDate: null,
                    subscriptionEndDate: null,
                    subscriptionCancelled: false,
                    completedLessons: {},
                    billingPeriod: 'monthly',
                    language: 'en',
                    createdAt: new Date().toISOString(),
                    displayName: user.displayName || 'User',
                    email: user.email,
                    isAdmin: false,
                    hasPassword: false
                };

                try {
                    const userRef = doc(db, 'users', user.uid);
                    await setDoc(userRef, initialData, { merge: true });
                } catch (error) {
                    console.error('Error initializing user:', error);
                }

                localStorage.setItem('luaquestProgress', JSON.stringify(initialData));
                showMessage('✅ Account created! Please set a password.', 'success');
            } else {
                showMessage('✅ Successfully signed in with Google!', 'success');
            }

        } catch (error) {
            console.error('Google sign-in error:', error);
            handleAuthError(error);
        }
    };

    // ===== LOGOUT =====
    window.logout = async function() {
        if (!confirm('Are you sure you want to log out?')) return;

        try {
            await signOut(auth);
            localStorage.removeItem('luaquestProgress');
            showMessage('✅ Logged out', 'success');
        } catch (error) {
            console.error('Logout error:', error);
            showMessage('⚠️ Error logging out: ' + error.message, 'error');
        }
    };

    // ===== PASSWORD RESET =====
    let resetEmailAddress = '';
    let resetVerificationCode = '';

    window.sendResetCode = async function(event, isResend = false) {
        if (event) event.preventDefault();
        const email = document.getElementById('resetEmail').value;

        try {
            const sendCodeFunction = firebase.functions().httpsCallable('sendPasswordResetCode');
            await sendCodeFunction({ email: email });

            resetEmailAddress = email;
            showMessage(isResend ? '✅ New code sent!' : '✅ Code sent!', 'success');

            document.getElementById('forgotPasswordScreen').style.display = 'none';
            document.getElementById('verifyCodeScreen').style.display = 'flex';
            document.getElementById('codeSentTo').textContent = `We sent a 6-digit code to ${email}`;

        } catch (error) {
            console.error('❌ Send code error:', error);
            showMessage('⚠️ Error: ' + error.message, 'error');
        }
    };

    window.verifyResetCode = async function(event) {
        event.preventDefault();
        const code = document.getElementById('verificationCode').value;

        try {
            const verifyCodeFunction = firebase.functions().httpsCallable('verifyPasswordResetCode');
            await verifyCodeFunction({ email: resetEmailAddress, code: code });

            resetVerificationCode = code;
            showMessage('✅ Code verified!', 'success');

            document.getElementById('verifyCodeScreen').style.display = 'none';
            document.getElementById('newPasswordScreen').style.display = 'flex';

        } catch (error) {
            console.error('❌ Verify code error:', error);
            showMessage('⚠️ Invalid code', 'error');
        }
    };

    window.resetPassword = async function(event) {
        event.preventDefault();
        const newPassword = document.getElementById('newPassword').value;
        const confirmPassword = document.getElementById('confirmNewPassword').value;

        if (newPassword !== confirmPassword) {
            showMessage('⚠️ Passwords do not match!', 'error');
            return;
        }

        try {
            const resetPasswordFunction = firebase.functions().httpsCallable('resetPasswordWithCode');
            await resetPasswordFunction({
                email: resetEmailAddress,
                code: resetVerificationCode,
                newPassword: newPassword
            });

            showMessage('✅ Password reset successful!', 'success');
            resetEmailAddress = '';
            resetVerificationCode = '';
            setTimeout(() => showLoginScreen(), 2000);

        } catch (error) {
            console.error('❌ Reset password error:', error);
            showMessage('⚠️ Error resetting password: ' + error.message, 'error');
        }
    };

    // ===== SET PASSWORD AFTER GOOGLE =====
    window.setPasswordAfterGoogle = async function(event) {
        event.preventDefault();
        const password = document.getElementById('googleAccountPassword').value;
        const confirmPassword = document.getElementById('googleAccountConfirmPassword').value;

        if (password !== confirmPassword) {
            showMessage('⚠️ Passwords do not match!', 'error');
            return;
        }

        try {
            const user = auth.currentUser;
            if (!user) return;

            const updatePasswordFunction = firebase.functions().httpsCallable('updateUserPassword');
            await updatePasswordFunction({ password: password });

            const userRef = doc(db, 'users', user.uid);
            await setDoc(userRef, { hasPassword: true }, { merge: true });

            showMessage('✅ Password set!', 'success');
            setTimeout(() => skipPasswordSetup(), 1500);

        } catch (error) {
            console.error('❌ Set password error:', error);
            showMessage('⚠️ Error: ' + error.message, 'error');
        }
    };

    window.skipPasswordSetup = function() {
        document.getElementById('setPasswordAfterGoogleScreen').style.display = 'none';
        document.getElementById('mainApp').style.display = 'block';

        const homePageContent = document.getElementById('homePageContent');
        if (homePageContent) {
            homePageContent.style.display = 'block';
            homePageContent.offsetHeight;
            homePageContent.classList.add('fade-in-up');
        }

        document.querySelectorAll('.nav-link').forEach(link => link.classList.remove('active'));
        const navLinks = document.querySelectorAll('.nav-link');
        if (navLinks.length > 0) navLinks[0].classList.add('active');

        const user = auth.currentUser;
        if (user) {
            loadProgressFromFirestore(user).then(() => {
                if (typeof loadChapters === 'function') loadChapters();
                if (typeof updateUpgradeButton === 'function') updateUpgradeButton();
            });
        }

        showMessage('✅ Welcome to LuaQuest!', 'success');
    };

    // ===== DELETE ACCOUNT =====
    window.deleteAccount = async function() {
        const confirmed1 = confirm('⚠️ Are you sure you want to delete your account? This cannot be undone!');
        if (!confirmed1) return;

        const user = auth.currentUser;
        if (!user) return;

        const emailConfirmation = prompt('Type your email to confirm deletion:\n' + user.email);
        if (emailConfirmation !== user.email) {
            showMessage('❌ Email does not match.', 'error');
            return;
        }

        try {
            const deleteAccountFunction = firebase.functions().httpsCallable('deleteUserAccount');
            await deleteAccountFunction();
            localStorage.removeItem('luaquestProgress');
            showMessage('✅ Account deleted.', 'success');
            setTimeout(() => window.location.reload(), 2000);
        } catch (error) {
            console.error('❌ Delete account error:', error);
            showMessage('⚠️ Error: ' + error.message, 'error');
        }
    };

    function handleAuthError(error) {
        let message = '⚠️ An error occurred: ' + error.message;
        // (Error mapping omitted for brevity, kept generic)
        showMessage(message, 'error');
    }

    async function findBetterAccount(email, currentUid) {
        if (!email) return null;
        try {
            const snapshot = await db.collection('users').where('email', '==', email).get();
            let bestAccount = null;
            snapshot.forEach(doc => {
                if (doc.id === currentUid) return;
                const data = doc.data();
                if (!bestAccount) bestAccount = data;
                else if (data.isPremium && !bestAccount.isPremium) bestAccount = data;
                else if (data.lastUpdated && bestAccount.lastUpdated && new Date(data.lastUpdated) > new Date(bestAccount.lastUpdated)) bestAccount = data;
            });
            return bestAccount;
        } catch (e) {
            console.error("Error finding better account:", e);
            return null;
        }
    }

    async function initializeNewUser(user) {
        const betterAccount = await findBetterAccount(user.email, user.uid);

        let initialData = betterAccount ? {
            ...betterAccount,
            email: user.email,
            displayName: betterAccount.displayName || user.displayName || 'User',
            lastUpdated: new Date().toISOString(),
            hasPassword: user.providerData && user.providerData.some(p => p.providerId === 'password')
        } : {
            gems: 0,
            streak: 0,
            lastActivityDate: new Date().toDateString(),
            isPremium: false,
            subscriptionStartDate: null,
            subscriptionEndDate: null,
            subscriptionCancelled: false,
            completedLessons: {},
            billingPeriod: 'monthly',
            language: 'en',
            createdAt: new Date().toISOString(),
            displayName: user.displayName || 'User',
            email: user.email,
            isAdmin: false,
            hasPassword: user.providerData && user.providerData.some(p => p.providerId === 'password')
        };

        localStorage.setItem('luaquestProgress', JSON.stringify(initialData));

        try {
            const userRef = doc(db, 'users', user.uid);
            await setDoc(userRef, initialData, { merge: true });
        } catch (error) {
            console.error('Error initializing user:', error);
        }
    }

    async function updateUserUI(user) {
        const displayName = user.displayName || user.email.split('@')[0];
        await ensureAdminAccess(user);
        await checkAdminStatus(user);
        if (typeof loadProfileInfo === 'function') loadProfileInfo();
    }

    async function checkAdminStatus(user) {
        const tokenResult = await user.getIdTokenResult();
        const adminMenuItem = document.getElementById('adminMenuItem');
        if (adminMenuItem) {
            adminMenuItem.style.display = tokenResult.claims.admin ? 'block' : 'none';
        }
    }

    // ===== FIRESTORE FUNCTIONS =====
    function setupSubscriptionListener(user) {
        if (firestoreUnsubscribe) firestoreUnsubscribe();

        const userRef = doc(db, 'users', user.uid);
        firestoreUnsubscribe = onSnapshot(userRef, (docSnapshot) => {
            if (docSnapshot.exists) {
                const userData = docSnapshot.data();

                if (typeof playerData !== 'undefined') {
                    playerData.isPremium = userData.isPremium === true;
                    playerData.subscriptionCancelled = userData.subscriptionCancelled === true;
                    playerData.subscriptionEndDate = userData.subscriptionEndDate || null;
                    playerData.subscriptionStartDate = userData.subscriptionStartDate || null;
                    playerData.billingPeriod = userData.billingPeriod || 'monthly';
                }

                const currentProgress = JSON.parse(localStorage.getItem('luaquestProgress') || '{}');
                const updatedProgress = { ...currentProgress, ...userData };
                localStorage.setItem('luaquestProgress', JSON.stringify(updatedProgress));

                const settingsPage = document.getElementById('settingsPage');
                if (settingsPage && settingsPage.style.display !== 'none') {
                    if (typeof window.updateSubscriptionUIv2 === 'function') {
                        window.updateSubscriptionUIv2(userData);
                    }
                }

                if (typeof loadChapters === 'function') loadChapters();
            }
        }, error => console.error('Error in subscription listener:', error));
    }

    async function loadProgressFromFirestore(user) {
        try {
            const userRef = doc(db, 'users', user.uid);
            const userSnap = await getDoc(userRef);

            if (userSnap.exists()) {
                let data = userSnap.data();
                const betterAccount = await findBetterAccount(user.email, user.uid);
                if (betterAccount) {
                    data = { ...betterAccount, email: user.email, displayName: betterAccount.displayName || data.displayName, lastUpdated: new Date().toISOString() };
                    await setDoc(userRef, data, { merge: true });
                }

                if (typeof playerData !== 'undefined') {
                    playerData.isPremium = data.isPremium === true;
                    playerData.subscriptionCancelled = data.subscriptionCancelled === true;
                    playerData.subscriptionEndDate = data.subscriptionEndDate || null;
                    playerData.subscriptionStartDate = data.subscriptionStartDate || null;
                    playerData.billingPeriod = data.billingPeriod || 'monthly';
                    playerData.gems = data.gems || 0;
                    playerData.streak = data.streak || 0;
                    playerData.completedLessons = data.completedLessons || {};
                    playerData.lastActivityDate = data.lastActivityDate || null;
                    playerData.language = data.language || 'en';
                }
                localStorage.setItem('luaquestProgress', JSON.stringify(data));
            } else {
                await initializeNewUser(user);
            }
        } catch (error) {
            console.error('Error loading from Firestore:', error);
            const savedProgress = localStorage.getItem('luaquestProgress');
            if (!savedProgress) initializeNewUser(user);
        }
    }

    window.saveProgressToFirestore = async function() {
        if (!currentUser) return;
        try {
            const progress = localStorage.getItem('luaquestProgress');
            if (!progress) return;
            const data = JSON.parse(progress);
            const userRef = doc(db, 'users', currentUser.uid);
            await setDoc(userRef, {
                gems: data.gems,
                streak: data.streak,
                lastActivityDate: data.lastActivityDate,
                isPremium: data.isPremium,
                subscriptionStartDate: data.subscriptionStartDate,
                subscriptionEndDate: data.subscriptionEndDate,
                subscriptionCancelled: data.subscriptionCancelled,
                completedLessons: data.completedLessons || {},
                billingPeriod: data.billingPeriod,
                language: data.language,
                lastUpdated: new Date().toISOString(),
                email: currentUser.email,
                displayName: currentUser.displayName || 'User'
            }, { merge: true });
        } catch (error) {
            console.error('❌ Error saving to Firestore:', error);
        }
    };

    setInterval(() => {
        if (currentUser && typeof window.saveProgressToFirestore === 'function') {
            window.saveProgressToFirestore();
        }
    }, 30000);

    window.getCurrentUser = () => currentUser;
    window.isUserLoggedIn = () => currentUser !== null;

    console.log('✅ Firebase Auth initialized successfully');
})();
