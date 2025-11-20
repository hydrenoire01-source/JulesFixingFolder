// ===== SCRIPT DE CORRECTION DE LA DATE D'ABONNEMENT =====
// Copiez-collez ce code dans la console du navigateur (F12) quand vous êtes connecté

async function fixSubscriptionDate() {
    try {
        const user = firebase.auth().currentUser;
        if (!user) {
            console.error('❌ Vous devez être connecté');
            return;
        }
        
        // Nouvelle date de fin : 16 novembre 2026 (1 an depuis aujourd'hui)
        const correctEndDate = new Date('2026-11-16T00:00:00Z');
        
        console.log('🔄 Correction de la date d abonnement...');
        console.log('📅 Nouvelle date de fin:', correctEndDate.toISOString());
        
        await firebase.firestore().collection('users').doc(user.uid).update({
            subscriptionEndDate: correctEndDate.toISOString(),
            billingPeriod: 'yearly',
            lastStripeUpdate: firebase.firestore.FieldValue.serverTimestamp()
        });
        
        console.log('✅ Date corrigée avec succès !');
        console.log('🔄 Rechargez la page pour voir les changements');
        
        return {
            success: true,
            newEndDate: correctEndDate.toISOString()
        };
    } catch (error) {
        console.error('❌ Erreur:', error);
        return { success: false, error: error.message };
    }
}

// Exécuter la correction
fixSubscriptionDate();
