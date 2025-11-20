// ===== MASCOTTE INTERACTIVE =====

document.addEventListener('DOMContentLoaded', function() {
    const mascot = document.getElementById('mascot');
    if (!mascot) return;
    
    const leftPupil = document.querySelector('.left-eye .pupil');
    const rightPupil = document.querySelector('.right-eye .pupil');
    
    // Démarrer directement en mode idle
    mascot.classList.add('idle');
    
    // Suivre la souris avec les yeux (smooth)
    let targetX = { left: 0, right: 0 };
    let targetY = { left: 0, right: 0 };
    let currentX = { left: 0, right: 0 };
    let currentY = { left: 0, right: 0 };
    
    document.addEventListener('mousemove', (e) => {
        if (!leftPupil || !rightPupil) return;
        
        const leftEye = document.querySelector('.left-eye');
        const rightEye = document.querySelector('.right-eye');
        
        if (!leftEye || !rightEye) return;
        
        const leftEyeRect = leftEye.getBoundingClientRect();
        const rightEyeRect = rightEye.getBoundingClientRect();
        
        // Calculer les positions cibles
        const leftTarget = calculatePupilPosition(leftEyeRect, e.clientX, e.clientY);
        const rightTarget = calculatePupilPosition(rightEyeRect, e.clientX, e.clientY);
        
        targetX.left = leftTarget.x;
        targetY.left = leftTarget.y;
        targetX.right = rightTarget.x;
        targetY.right = rightTarget.y;
    });
    
    function calculatePupilPosition(eyeRect, mouseX, mouseY) {
        const eyeCenterX = eyeRect.left + eyeRect.width / 2;
        const eyeCenterY = eyeRect.top + eyeRect.height / 2;
        
        const angle = Math.atan2(mouseY - eyeCenterY, mouseX - eyeCenterX);
        const distance = Math.min(
            Math.sqrt(Math.pow(mouseX - eyeCenterX, 2) + Math.pow(mouseY - eyeCenterY, 2)) / 20,
            4
        );
        
        return {
            x: Math.cos(angle) * distance,
            y: Math.sin(angle) * distance
        };
    }
    
    // Animation smooth des pupilles
    function animatePupils() {
        const smoothness = 0.15;
        
        currentX.left += (targetX.left - currentX.left) * smoothness;
        currentY.left += (targetY.left - currentY.left) * smoothness;
        currentX.right += (targetX.right - currentX.right) * smoothness;
        currentY.right += (targetY.right - currentY.right) * smoothness;
        
        if (leftPupil) {
            leftPupil.style.transform = `translate(calc(-50% + ${currentX.left}px), calc(-50% + ${currentY.left}px))`;
        }
        if (rightPupil) {
            rightPupil.style.transform = `translate(calc(-50% + ${currentX.right}px), calc(-50% + ${currentY.right}px))`;
        }
        
        requestAnimationFrame(animatePupils);
    }
    
    animatePupils();
});
