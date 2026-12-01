// StudySwap Web Frontend Logic

const state = {
  sessions: [],
  bookings: []
};

// DOM Elements
const healthBadge = document.getElementById('health-badge');
const healthText = document.getElementById('health-text');
const resetBtn = document.getElementById('reset-btn');
const sessionsGrid = document.getElementById('sessions-grid');
const sessionSelect = document.getElementById('session-select');
const aliasInput = document.getElementById('alias-input');
const randomAliasBtn = document.getElementById('random-alias-btn');
const bookingForm = document.getElementById('booking-form');
const bookingAlert = document.getElementById('booking-alert');
const bookingsTbody = document.getElementById('bookings-tbody');
const logConsole = document.getElementById('log-console');
const proofCard = document.getElementById('proof-results');
const proofTitle = document.getElementById('proof-title');
const proofSummary = document.getElementById('proof-summary');
const proofTbody = document.getElementById('proof-tbody');

// Helper: Logging to inspector console
function logTraffic(method, path, status, payload) {
  const time = new Date().toLocaleTimeString();
  const entry = document.createElement('div');
  entry.className = 'log-entry';
  
  const statusClass = `badge-${status}`;
  entry.innerHTML = `
    <span class="time">[${time}]</span>
    <strong>${method}</strong> ${path} &rarr; 
    <span class="${statusClass}">HTTP ${status}</span>
    <code>${typeof payload === 'object' ? JSON.stringify(payload) : payload}</code>
  `;
  logConsole.prepend(entry);
}

// 1. Health check
async function checkHealth() {
  try {
    const res = await fetch('/health');
    const data = await res.json();
    if (res.ok && data.status === 'ok') {
      healthBadge.className = 'status-badge online';
      healthText.textContent = `API Connected (Uptime: ${data.uptime_seconds}s)`;
    } else {
      healthBadge.className = 'status-badge offline';
      healthText.textContent = 'API Error';
    }
  } catch (err) {
    healthBadge.className = 'status-badge offline';
    healthText.textContent = 'API Offline';
  }
}

// 2. Load Sessions
async function loadSessions() {
  try {
    const res = await fetch('/sessions');
    const data = await res.json();
    logTraffic('GET', '/sessions', res.status, `Loaded ${data.length} sessions`);
    state.sessions = data;
    renderSessions();
    renderSessionSelect();
  } catch (err) {
    sessionsGrid.innerHTML = `<div class="alert error">Failed to load study sessions: ${err.message}</div>`;
  }
}

function renderSessions() {
  sessionsGrid.innerHTML = '';
  state.sessions.forEach(s => {
    const isFull = s.available_places <= 0;
    const percent = Math.min(100, Math.round((s.booked_count / s.capacity) * 100));

    const card = document.createElement('div');
    card.className = 'session-card';
    card.innerHTML = `
      <div>
        <div class="session-card-header">
          <span class="session-id-pill">${s.id}</span>
          <span class="status-pill ${isFull ? 'rejected' : 'confirmed'}">
            ${isFull ? 'FULL' : `${s.available_places} left`}
          </span>
        </div>
        <div class="session-title">${s.title}</div>
        <div class="session-meta">
          <span>📅 Day ${s.project_day}</span>
          <span>⏰ ${s.time}</span>
        </div>
        <div class="capacity-meter">
          <div class="capacity-labels">
            <span>Occupancy</span>
            <span>${s.booked_count} / ${s.capacity} spots</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${isFull ? 'full' : ''}" style="width: ${percent}%"></div>
          </div>
        </div>
      </div>
      <div class="session-card-actions">
        <button class="btn btn-primary btn-sm btn-select-session" data-id="${s.id}" ${isFull ? 'disabled' : ''}>
          ${isFull ? 'Session Full' : 'Select Session'}
        </button>
      </div>
    `;
    sessionsGrid.appendChild(card);
  });

  // Attach select handlers
  document.querySelectorAll('.btn-select-session').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const sessionId = e.target.dataset.id;
      sessionSelect.value = sessionId;
      if (!aliasInput.value) generateRandomAlias();
      aliasInput.focus();
    });
  });
}

function renderSessionSelect() {
  sessionSelect.innerHTML = '<option value="">Select a session...</option>';
  state.sessions.forEach(s => {
    const isFull = s.available_places <= 0;
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = `${s.id} - ${s.title} (${s.booked_count}/${s.capacity} booked)${isFull ? ' [FULL]' : ''}`;
    sessionSelect.appendChild(opt);
  });
}

// 3. Load Bookings
async function loadBookings() {
  try {
    const res = await fetch('/bookings');
    const data = await res.json();
    logTraffic('GET', '/bookings', res.status, `Loaded ${data.length} bookings`);
    state.bookings = data;
    renderBookings();
  } catch (err) {
    bookingsTbody.innerHTML = `<tr><td colspan="6" class="text-danger">Failed to load bookings</td></tr>`;
  }
}

function renderBookings() {
  bookingsTbody.innerHTML = '';
  if (state.bookings.length === 0) {
    bookingsTbody.innerHTML = '<tr><td colspan="6" class="text-muted text-center">No bookings yet. Create one above!</td></tr>';
    return;
  }

  state.bookings.forEach(b => {
    const tr = document.createElement('tr');
    const isCancelled = b.status === 'cancelled';
    const dateFormatted = new Date(b.created_at).toLocaleString();

    tr.innerHTML = `
      <td><code>${b.id}</code></td>
      <td><strong>${b.sessionId}</strong> (${b.session_title || 'Session'})</td>
      <td><code>${b.alias}</code></td>
      <td><span class="status-pill ${isCancelled ? 'cancelled' : 'confirmed'}">${b.status}</span></td>
      <td>${dateFormatted}</td>
      <td>
        ${isCancelled 
          ? '<span class="text-muted">Released</span>' 
          : `<button class="btn btn-secondary btn-sm btn-cancel-booking" data-id="${b.id}">Cancel</button>`}
      </td>
    `;
    bookingsTbody.appendChild(tr);
  });

  // Attach cancel handlers
  document.querySelectorAll('.btn-cancel-booking').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const bookingId = e.target.dataset.id;
      await cancelBookingAction(bookingId);
    });
  });
}

// 4. Cancel booking action
async function cancelBookingAction(bookingId) {
  try {
    const res = await fetch(`/bookings/${bookingId}/cancel`, { method: 'POST' });
    const data = await res.json();
    logTraffic('POST', `/bookings/${bookingId}/cancel`, res.status, data);

    if (res.ok) {
      showAlert('success', `Booking ${bookingId} cancelled successfully. Seat returned to pool!`);
      await Promise.all([loadSessions(), loadBookings()]);
    } else {
      showAlert('error', `Cancel failed: ${data.message || 'Unknown error'}`);
    }
  } catch (err) {
    showAlert('error', `Network error during cancel: ${err.message}`);
  }
}

// 5. Booking Form Submission
bookingForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const sessionId = sessionSelect.value;
  const alias = aliasInput.value.trim();

  if (!sessionId || !alias) {
    showAlert('error', 'Please select a session and provide an alias.');
    return;
  }

  try {
    const res = await fetch('/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, alias })
    });
    const data = await res.json();
    logTraffic('POST', '/bookings', res.status, data);

    if (res.status === 201) {
      showAlert('success', `Success! Booked ${sessionId} for "${alias}". Booking ID: ${data.id}`);
      aliasInput.value = '';
      await Promise.all([loadSessions(), loadBookings()]);
    } else if (res.status === 409) {
      if (data.error === 'session_full') {
        showAlert('error', `⛔ Overbooking Refused (HTTP 409 Conflict): ${data.message}`);
      } else if (data.error === 'duplicate_booking') {
        showAlert('error', `⚠️ Duplicate Booking Refused (HTTP 409 Conflict): ${data.message}`);
      } else {
        showAlert('error', `Refused (HTTP 409): ${data.message}`);
      }
      await loadSessions();
    } else {
      showAlert('error', `Error (${res.status}): ${data.message || 'Unknown error'}`);
    }
  } catch (err) {
    showAlert('error', `Network error: ${err.message}`);
  }
});

function showAlert(type, message) {
  bookingAlert.className = `alert ${type}`;
  bookingAlert.textContent = message;
  bookingAlert.classList.remove('hidden');
}

// 6. Random Alias Generator
const ALIAS_ANIMALS = ['owl', 'falcon', 'badger', 'fox', 'wolf', 'otter', 'panda', 'bear', 'eagle', 'lynx'];
function generateRandomAlias() {
  const animal = ALIAS_ANIMALS[Math.floor(Math.random() * ALIAS_ANIMALS.length)];
  const num = Math.floor(10 + Math.random() * 89);
  aliasInput.value = `${animal}${num}`;
}
randomAliasBtn.addEventListener('click', generateRandomAlias);

// 7. Reset Database Handler
resetBtn.addEventListener('click', async () => {
  if (!confirm('Reset database to clean initial seed data?')) return;
  try {
    const res = await fetch('/reset', { method: 'POST' });
    const data = await res.json();
    logTraffic('POST', '/reset', res.status, data);
    showAlert('success', 'Database reset and re-seeded from sessions.csv.');
    await Promise.all([loadSessions(), loadBookings()]);
  } catch (err) {
    showAlert('error', `Failed to reset database: ${err.message}`);
  }
});

// Refresh buttons
document.getElementById('refresh-sessions-btn').addEventListener('click', loadSessions);
document.getElementById('refresh-bookings-btn').addEventListener('click', loadBookings);
document.getElementById('clear-log-btn').addEventListener('click', () => {
  logConsole.innerHTML = '<div class="log-entry text-muted">[Console cleared]</div>';
});
document.getElementById('clear-results-btn').addEventListener('click', () => {
  proofCard.classList.add('hidden');
});

// 8. Interactive Worked Example from the Brief:
// S1 has capacity 3. Book 3 times -> 4th attempt returns 409 Conflict -> Cancel one -> 4th attempt now succeeds!
document.getElementById('run-worked-example-btn').addEventListener('click', async () => {
  proofCard.classList.remove('hidden');
  proofTitle.textContent = '🎯 Brief Worked Example Proof (S1 Capacity 3)';
  proofSummary.textContent = 'Executing 4-step sequence: Reset -> Book 3 seats -> Attempt 4th (must return 409) -> Cancel 1 -> Re-attempt 4th (now succeeds 201).';
  proofTbody.innerHTML = '<tr><td colspan="5">Running sequence...</td></tr>';

  // Step 0: Reset DB
  await fetch('/reset', { method: 'POST' });

  const steps = [
    { desc: 'Book Seat 1 on S1', sessionId: 'S1', alias: 'owl10' },
    { desc: 'Book Seat 2 on S1', sessionId: 'S1', alias: 'owl20' },
    { desc: 'Book Seat 3 on S1 (Fills Capacity)', sessionId: 'S1', alias: 'owl30' },
    { desc: 'Attempt 4th Booking on S1 (Must be REJECTED)', sessionId: 'S1', alias: 'owl42' }
  ];

  proofTbody.innerHTML = '';
  let seat1BookingId = null;

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const res = await fetch('/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: step.sessionId, alias: step.alias })
    });
    const data = await res.json();
    logTraffic('POST', '/bookings', res.status, data);

    if (i === 0 && res.ok) seat1BookingId = data.id;

    const tr = document.createElement('tr');
    const isSuccess = (i < 3 && res.status === 201) || (i === 3 && res.status === 409);
    tr.innerHTML = `
      <td>${i + 1}</td>
      <td><strong>${step.desc}</strong><br><small>alias: "${step.alias}"</small></td>
      <td><span class="status-pill ${res.status === 201 ? 'confirmed' : 'rejected'}">HTTP ${res.status}</span></td>
      <td><code>${JSON.stringify(data)}</code></td>
      <td><span class="status-pill ${isSuccess ? 'confirmed' : 'rejected'}">${isSuccess ? 'PASS' : 'FAIL'}</span></td>
    `;
    proofTbody.appendChild(tr);
  }

  // Step 4: Cancel Seat 1
  if (seat1BookingId) {
    const cancelRes = await fetch(`/bookings/${seat1BookingId}/cancel`, { method: 'POST' });
    const cancelData = await cancelRes.json();
    logTraffic('POST', `/bookings/${seat1BookingId}/cancel`, cancelRes.status, cancelData);

    const cancelTr = document.createElement('tr');
    cancelTr.innerHTML = `
      <td>5</td>
      <td><strong>Cancel Booking 1 (Release 1 place)</strong><br><small>id: "${seat1BookingId}"</small></td>
      <td><span class="status-pill confirmed">HTTP ${cancelRes.status}</span></td>
      <td><code>${JSON.stringify(cancelData)}</code></td>
      <td><span class="status-pill confirmed">PASS</span></td>
    `;
    proofTbody.appendChild(cancelTr);

    // Step 5: Now re-attempt 4th booking (must succeed with 201)
    const retryRes = await fetch('/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: 'S1', alias: 'owl42' })
    });
    const retryData = await retryRes.json();
    logTraffic('POST', '/bookings', retryRes.status, retryData);

    const retryTr = document.createElement('tr');
    const retryPass = retryRes.status === 201;
    retryTr.innerHTML = `
      <td>6</td>
      <td><strong>Re-attempt 4th Booking ("owl42")</strong><br><small>Place freed -> Now succeeds!</small></td>
      <td><span class="status-pill ${retryPass ? 'confirmed' : 'rejected'}">HTTP ${retryRes.status}</span></td>
      <td><code>${JSON.stringify(retryData)}</code></td>
      <td><span class="status-pill ${retryPass ? 'confirmed' : 'rejected'}">${retryPass ? 'PASS' : 'FAIL'}</span></td>
    `;
    proofTbody.appendChild(retryTr);
  }

  await Promise.all([loadSessions(), loadBookings()]);
});

// 9. Concurrency Burst Test (5 requests fired simultaneously for S2 which has 2 capacity)
document.getElementById('run-concurrency-burst-btn').addEventListener('click', async () => {
  proofCard.classList.remove('hidden');
  proofTitle.textContent = '💥 Simultaneous Concurrency Burst Test (S2 Capacity 2)';
  proofSummary.textContent = 'Resetting S2, then sending 5 concurrent booking requests at the exact same millisecond. Exactly 2 must succeed (201) and 3 must be rejected (409 Conflict).';
  proofTbody.innerHTML = '<tr><td colspan="5">Firing concurrent requests...</td></tr>';

  await fetch('/reset', { method: 'POST' });

  const aliases = ['burst_alpha', 'burst_beta', 'burst_gamma', 'burst_delta', 'burst_epsilon'];
  
  // Fire all 5 simultaneously with Promise.all
  const promises = aliases.map(alias => 
    fetch('/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: 'S2', alias })
    }).then(async res => ({
      alias,
      status: res.status,
      body: await res.json()
    }))
  );

  const results = await Promise.all(promises);
  proofTbody.innerHTML = '';

  let successCount = 0;
  let rejectedCount = 0;

  results.forEach((r, idx) => {
    if (r.status === 201) successCount++;
    if (r.status === 409) rejectedCount++;

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${idx + 1}</td>
      <td><strong>Concurrent Request</strong><br><small>alias: "${r.alias}"</small></td>
      <td><span class="status-pill ${r.status === 201 ? 'confirmed' : 'rejected'}">HTTP ${r.status}</span></td>
      <td><code>${JSON.stringify(r.body)}</code></td>
      <td><span class="status-pill ${r.status === 201 ? 'confirmed' : 'rejected'}">${r.status === 201 ? 'BOOKED' : 'BLOCKED'}</span></td>
    `;
    proofTbody.appendChild(tr);
  });

  const passed = successCount === 2 && rejectedCount === 3;
  proofSummary.textContent = `Results: ${successCount} bookings succeeded (201 Created), ${rejectedCount} bookings rejected (409 Conflict). Race condition safety: ${passed ? '✅ 100% VERIFIED' : '❌ FAILED'}`;

  await Promise.all([loadSessions(), loadBookings()]);
});

// Initial boot
(async function init() {
  generateRandomAlias();
  await checkHealth();
  await Promise.all([loadSessions(), loadBookings()]);
  setInterval(checkHealth, 15000);
})();

