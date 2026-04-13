// Global State
let baseStressScore = 0.0;
let currentStressScore = 0.0; 
let currentTime = 0; 
let activities = [];
let historyData = [];
let timeLabels = [];

// Chart Configuration
Chart.defaults.font.family = "'Outfit', sans-serif";
Chart.defaults.color = '#94a3b8';
const ctx = document.getElementById('stressChart').getContext('2d');

let gradient = ctx.createLinearGradient(0, 0, 0, 300);
gradient.addColorStop(0, 'rgba(139, 92, 246, 0.5)');
gradient.addColorStop(1, 'rgba(139, 92, 246, 0.0)');

const stressChart = new Chart(ctx, {
    type: 'line',
    data: {
        labels: timeLabels,
        datasets: [{
            label: 'Cumulative Stress Level',
            data: historyData,
            borderColor: '#8b5cf6',
            backgroundColor: gradient,
            borderWidth: 4,
            fill: true,
            tension: 0.5,
            pointBackgroundColor: '#050505',
            pointBorderColor: '#8b5cf6',
            pointBorderWidth: 2,
            pointRadius: 5,
            pointHoverRadius: 7
        }]
    },
    options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
            y: {
                beginAtZero: true,
                max: 10,
                grid: { color: 'rgba(255,255,255,0.03)', drawBorder: false },
                ticks: { color: '#94a3b8', font: { size: 11 } }
            },
            x: {
                grid: { display: false, drawBorder: false },
                ticks: { color: '#94a3b8', font: { size: 11 } }
            }
        },
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: 'rgba(5, 5, 5, 0.8)',
                titleColor: '#fff',
                bodyColor: '#fff',
                borderColor: 'rgba(255,255,255,0.1)',
                borderWidth: 1,
                padding: 12,
                displayColors: false,
                callbacks: {
                    label: function(context) {
                        return 'Stress Level: ' + context.parsed.y.toFixed(1);
                    }
                }
            }
        },
        interaction: {
            intersect: false,
            mode: 'index',
        },
    }
});

// Format minutes to HH:MM AM/PM
function formatTime(minutes) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    const ampm = h >= 12 ? 'PM' : 'AM';
    const displayH = h % 12 || 12;
    const displayM = m < 10 ? '0' + m : m;
    return `${displayH}:${displayM} ${ampm}`;
}

document.getElementById('start-day-btn').addEventListener('click', () => {
    const sleepHours = parseFloat(document.getElementById('sleep-hours').value);
    const wakeTimeVal = document.getElementById('wake-time').value;

    if (isNaN(sleepHours) || !wakeTimeVal) {
        alert("Please enter valid sleep hours and wake-up time.");
        return;
    }

    // Calculate baseline stress from sleep
    let initialStress = 5.0 - ((sleepHours - 5) * 1.5);
    if(sleepHours >= 8) initialStress = 1.0;
    
    baseStressScore = Math.max(1, Math.min(10, initialStress));
    currentStressScore = baseStressScore;
    
    // Parse HH:MM to minutes
    const [h, m] = wakeTimeVal.split(':').map(Number);
    currentTime = (h * 60) + m;

    activities = [];
    refreshTimelineAndChart();

    document.getElementById('setup-card').style.display = 'none';
    const logCard = document.getElementById('log-card');
    logCard.style.display = 'block';
    setTimeout(() => logCard.style.opacity = '1', 50);

    document.getElementById('act-start').value = wakeTimeVal;
});

function refreshTimelineAndChart() {
    activities.sort((a, b) => a.startMins - b.startMins); // Chronological Order
    
    historyData = [baseStressScore];
    timeLabels = [formatTime(currentTime)];
    let simulatedStress = baseStressScore;
    let lastTimeMins = currentTime;

    const list = document.getElementById('activity-list');
    list.innerHTML = ''; // Clear list UI to rebuild

    if (activities.length === 0) {
        list.innerHTML = '<div class="empty-state">No activities scheduled yet. Add items to your daily schedule!</div>';
    }

    activities.forEach(act => {
        // Calculate gap recovery if there is a delay between last scheduled event and this one
        if (act.startMins > lastTimeMins) {
            const gapDuration = act.startMins - lastTimeMins;
            const gapHours = gapDuration / 60;
            const recovery = gapHours * 0.4; // Idle time naturally reduces stress slightly
            simulatedStress -= recovery;
            simulatedStress = Math.max(1, Math.min(10, simulatedStress));
            
            // Add a point for the end of the idle gap (just before the next activity starts)
            historyData.push(simulatedStress);
            timeLabels.push(formatTime(act.startMins));
        }

        simulatedStress += act.delta;
        simulatedStress = Math.max(1, Math.min(10, simulatedStress));
        
        historyData.push(simulatedStress);
        timeLabels.push(act.endTimeStr);

        lastTimeMins = act.endMins;

        // Build list item recursively
        const item = document.createElement('div');
        item.className = 'activity-item';
        item.style.setProperty('--type-color', getTypeColor(act.type));
        
        const impactClass = act.delta > 0 ? 'positive' : 'negative';
        const impactText = act.delta > 0 ? `+${act.delta.toFixed(1)}` : act.delta.toFixed(1);

        item.innerHTML = `
            <div class="act-details">
                <h3>${act.name}</h3>
                <p>${act.time} • ${act.duration}m • ${act.type.toUpperCase()}</p>
            </div>
            <div class="act-impact ${impactClass}">
                ${impactText}
            </div>
        `;
        list.prepend(item); 
    });

    currentStressScore = simulatedStress;

    // Update Chart
    stressChart.data.labels = timeLabels;
    stressChart.data.datasets[0].data = historyData;
    stressChart.update();
    
    updateDashboardUI();
}

// Activity processing logic
document.getElementById('add-btn').addEventListener('click', () => {
    let name = document.getElementById('act-name').value.trim();
    const type = document.getElementById('act-type').value;
    const startTimeVal = document.getElementById('act-start').value;
    const endTimeVal = document.getElementById('act-end').value;
    const intensity = parseInt(document.getElementById('act-intensity').value);

    // Validation
    if (!name) name = "Unnamed Activity";
    if (!startTimeVal || !endTimeVal) {
        alert("Please select both a Start Time and End Time.");
        return;
    }

    const [sh, sm] = startTimeVal.split(':').map(Number);
    let startMins = (sh * 60) + sm;

    // Shift start time if it intuitively crossed midnight to prevent chart from looping backwards
    if (activities.length > 0) {
        const lastEnd = activities[activities.length - 1].endMins;
        if (startMins < lastEnd - 12 * 60) startMins += 24 * 60; // likely meant next day
    } else if (startMins < (currentTime - 4 * 60)) {
        startMins += 24 * 60; // if way before wake time, likely next day
    }

    const [eh, em] = endTimeVal.split(':').map(Number);
    let endMins = (eh * 60) + em;

    if (endMins < startMins) {
        endMins += 24 * 60; // crossed midnight relative to start time
    }

    const duration = endMins - startMins;

    if (duration <= 0) {
        alert("End time must be after start time.");
        return;
    }

    // Calculate Stress Impact
    let delta = 0;
    const durationFactor = duration / 30; // normalized to 30 min blocks
    
    switch (type) {
        case 'work': // Increases stress
        case 'commute':
            delta = (intensity * 0.15) * durationFactor;
            break;
        case 'physical': // Intense workout raises temporary physical stress, light workout reduces mental stress
            if (intensity > 7) delta = 0.5 * durationFactor;
            else delta = -0.5 * durationFactor;
            break;
        case 'social': // Usually reduces stress unless extreme
            delta = intensity > 8 ? 0.3 : -0.6 * durationFactor;
            break;
        case 'relax': // Greatly reduces stress
            delta = -(intensity * 0.2) * durationFactor;
            break;
    }

    const startTimeStr = formatTime(startMins);
    const endTimeStr = formatTime(endMins);

    // Save and Trigger recalculation
    activities.push({ name, type, duration, intensity, delta, time: `${startTimeStr} - ${endTimeStr}`, startMins, endMins, endTimeStr });
    
    // Defer chart recalculation and just show basic UI element
    const list = document.getElementById('activity-list');
    if (activities.length === 1) list.innerHTML = ''; // clear empty state
    
    const item = document.createElement('div');
    item.className = 'activity-item';
    item.style.setProperty('--type-color', getTypeColor(type));
    item.innerHTML = `
        <div class="act-details">
            <h3>${name}</h3>
            <p>${startTimeStr} - ${endTimeStr} • ${duration}m • ${type.toUpperCase()}</p>
        </div>
        <div class="act-impact" style="color: #94a3b8; font-size: 0.9rem;">
            Pending Focus...
        </div>
    `;
    list.prepend(item);
    
    // Setup for next activity iteration
    document.getElementById('act-name').value = '';
    document.getElementById('act-start').value = endTimeVal; // Auto-chain the times to prevent repetitive loop of entry
    document.getElementById('act-end').value = '';
    
    // Automatically focus on name for next input to speed up entry
    document.getElementById('act-name').focus();
});

// Run full calculation when requested
document.getElementById('calc-btn').addEventListener('click', () => {
    if (activities.length === 0) {
        alert("Please add at least one activity to schedule before calculating.");
        return;
    }
    refreshTimelineAndChart();
    // Scroll to dashboard for impact
    document.querySelector('.dashboard-card').scrollIntoView({ behavior: 'smooth' });
});

// UI render logic explicitly handled inside refreshTimelineAndChart now
// No need for updateListUI function anymore.

function getTypeColor(type) {
    const map = {
        'work': '#ef4444',     // Red
        'commute': '#f97316',  // Orange
        'physical': '#eab308', // Yellow
        'social': '#8b5cf6',   // Purple
        'relax': '#10b981'     // Green
    };
    return map[type] || '#94a3b8';
}

function updateDashboardUI() {
    const scoreText = document.getElementById('current-score');
    const meterFill = document.getElementById('meter-fill');
    const statusText = document.getElementById('stress-status');
    const recList = document.getElementById('recommendation-list');

    // Update numbers
    scoreText.innerText = currentStressScore.toFixed(1);
    meterFill.style.width = `${(currentStressScore / 10) * 100}%`;

    // Update Chart
    stressChart.update();

    // Determine status & colors
    let color, status, recs;

    if (currentStressScore >= 8) {
        status = "Critical Overload";
        color = "var(--accent-red)";
        recs = [
            "Your cumulative stress is peaking. You must step away from work.",
            "Try a 5-minute guided box breathing exercise.",
            "Do not start another high-intensity task."
        ];
    } else if (currentStressScore >= 6) {
        status = "Elevated Tension";
        color = "var(--accent-orange)";
        recs = [
            "Your load is heavy. A physical activity break or hydration is recommended.",
            "Consider shifting to a 'Relaxation' activity next."
        ];
    } else if (currentStressScore >= 4) {
        status = "Moderate Load";
        color = "var(--accent-primary)";
        recs = [
            "Sustainable pacing. Keep monitoring your endurance.",
            "You have capacity for standard work tasks."
        ];
    } else {
        status = "Calm / Recovered";
        color = "#10b981"; // Green
        recs = [
            "You are in a highly recovered state.",
            "Optimal time for deep, focused work or complex problem-solving."
        ];
    }

    statusText.innerText = status;
    statusText.style.color = color;
    statusText.style.textShadow = `0 0 10px ${color}`;
    meterFill.style.backgroundColor = color;
    meterFill.style.color = color; // For the box-shadow currentColor inheritance

    // Update Chart Color dynamically
    let newGradient = ctx.createLinearGradient(0, 0, 0, 300);
    let glowColor = color.replace(')', ', 0.5)').replace('rgb', 'rgba').replace('var(--accent-red)', 'rgba(239, 68, 68, 0.5)').replace('var(--accent-orange)', 'rgba(245, 158, 11, 0.5)').replace('var(--accent-primary)', 'rgba(139, 92, 246, 0.5)');
    let baseGlow = color.replace(')', ', 0.0)').replace('rgb', 'rgba').replace('var(--accent-red)', 'rgba(239, 68, 68, 0.0)').replace('var(--accent-orange)', 'rgba(245, 158, 11, 0.0)').replace('var(--accent-primary)', 'rgba(139, 92, 246, 0.0)');
    
    if (color === '#10b981') {
        glowColor = 'rgba(16, 185, 129, 0.5)';
        baseGlow = 'rgba(16, 185, 129, 0.0)';
    }

    newGradient.addColorStop(0, glowColor);
    newGradient.addColorStop(1, baseGlow);

    stressChart.data.datasets[0].borderColor = (color.startsWith('var') ? (color.includes('red') ? '#ef4444' : color.includes('orange') ? '#f59e0b' : '#8b5cf6') : color);
    stressChart.data.datasets[0].pointBorderColor = stressChart.data.datasets[0].borderColor;
    stressChart.data.datasets[0].backgroundColor = newGradient;
    stressChart.update();

    // Update Recommendations
    recList.innerHTML = recs.map(r => `
        <div class="rec-item" style="border-left: 3px solid ${color};">
            <div class="pulse-icon" style="background: ${color};"></div>
            <span>${r}</span>
        </div>
    `).join('');
}
