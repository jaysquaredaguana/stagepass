const API = "/api";

// ---------- Helpers ----------

function showToast(message, type = "success") {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.className = `toast ${type}`;
    setTimeout(() => toast.classList.add("hidden"), 4000);
}

async function apiFetch(url, options = {}) {
    const res = await fetch(url, {
        headers: { "Content-Type": "application/json" },
        ...options,
    });

    if (res.status === 204) return null;

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        if (data.errors) {
            const details = Object.entries(data.errors)
                .map(([field, msg]) => `${field}: ${msg}`)
                .join(", ");
            throw new Error(details);
        }
        throw new Error(data.message || `Request failed (${res.status})`);
    }
    return data;
}

// ---------- Tabs ----------

document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
        document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
        btn.classList.add("active");
        document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    });
});

// ---------- Loaders ----------

async function loadArtistsAndVenues() {
    const [artists, venues] = await Promise.all([
        apiFetch(`${API}/artists`),
        apiFetch(`${API}/venues`),
    ]);

    // Populate artist dropdowns
    const filterArtist = document.getElementById("filter-artist");
    const concertArtist = document.getElementById("concert-artist");
    filterArtist.innerHTML = `<option value="">Filter by Artist...</option>`;
    concertArtist.innerHTML = "";
    artists.forEach((a) => {
        filterArtist.innerHTML += `<option value="${a.id}">${a.name}</option>`;
        concertArtist.innerHTML += `<option value="${a.id}">${a.name}</option>`;
    });

    // Populate venue dropdown
    const concertVenue = document.getElementById("concert-venue");
    concertVenue.innerHTML = "";
    venues.forEach((v) => {
        concertVenue.innerHTML += `<option value="${v.id}">${v.name} (${v.city})</option>`;
    });

    // Render lists
    document.getElementById("artists-list").innerHTML = artists
        .map((a) => `
            <div class="card">
                <strong>${a.name}</strong> <span class="concert-meta">(${a.genre})</span>
                <p class="concert-meta">${a.bio || ""}</p>
            </div>
        `)
        .join("");

    document.getElementById("venues-list").innerHTML = venues
        .map((v) => `
            <div class="card">
                <strong>${v.name}</strong> <span class="concert-meta">— ${v.city}</span>
                <p class="concert-meta">Capacity: ${v.capacity}</p>
            </div>
        `)
        .join("");
}

async function loadConcerts(endpoint = `${API}/concerts`) {
    const concerts = await apiFetch(endpoint);

    // Populate booking concert dropdowns
    const bookingConcert = document.getElementById("booking-concert");
    const filterBookingConcert = document.getElementById("filter-booking-concert");
    if (endpoint === `${API}/concerts`) {
        bookingConcert.innerHTML = "";
        filterBookingConcert.innerHTML = `<option value="">All Concerts</option>`;
        concerts.forEach((c) => {
            bookingConcert.innerHTML += `<option value="${c.id}">${c.title} (€${c.ticketPrice})</option>`;
            filterBookingConcert.innerHTML += `<option value="${c.id}">${c.title}</option>`;
        });
    }

    const list = document.getElementById("concerts-list");
    if (concerts.length === 0) {
        list.innerHTML = `<p class="concert-meta">No concerts found.</p>`;
        return;
    }

    list.innerHTML = concerts
        .map((c) => `
            <div class="card concert-card">
                <h3>${c.title}</h3>
                <p class="concert-meta">${c.artist?.name || "Unknown Artist"} • ${c.venue?.name || "Unknown Venue"}</p>
                <p class="concert-meta">Date: ${c.date}</p>
                <div class="concert-stats">
                    <span>Price: <strong>€${Number(c.ticketPrice).toFixed(2)}</strong></span>
                    <span>Seats: <strong>${c.availableSeats} / ${c.totalSeats}</strong></span>
                </div>
                <div class="card-actions">
                    <button class="btn btn-primary" onclick="quickBook(${c.id})">Book</button>
                    <button class="btn btn-secondary" onclick="showSummary(${c.id})">Summary</button>
                    <button class="btn btn-danger" onclick="deleteConcert(${c.id})">Delete</button>
                </div>
            </div>
        `)
        .join("");
}

async function loadBookings(concertId = "") {
    const url = concertId ? `${API}/bookings/concert/${concertId}` : `${API}/bookings`;
    const bookings = await apiFetch(url);
    const tbody = document.getElementById("bookings-table-body");

    if (bookings.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="concert-meta">No bookings found.</td></tr>`;
        return;
    }

    tbody.innerHTML = bookings
        .map((b) => `
            <tr>
                <td>${b.id}</td>
                <td>${b.customerName}</td>
                <td>${b.customerEmail}</td>
                <td>${b.concert?.title || b.concert?.id}</td>
                <td>${b.numberOfTickets}</td>
                <td>€${Number(b.totalPrice).toFixed(2)}</td>
                <td>${b.bookingDate || "-"}</td>
                <td><button class="btn btn-danger" onclick="cancelBooking(${b.id})">Cancel</button></td>
            </tr>
        `)
        .join("");
}

// ---------- Actions ----------

window.quickBook = (concertId) => {
    document.querySelector('[data-tab="bookings"]').click();
    document.getElementById("booking-form").classList.remove("hidden");
    document.getElementById("booking-concert").value = concertId;
};

window.showSummary = async (concertId) => {
    try {
        const s = await apiFetch(`${API}/concerts/${concertId}/summary`);
        document.getElementById("summary-title").textContent = s.concertTitle;
        document.getElementById("summary-body").innerHTML = `
            <div class="summary-row"><span>Total Seats</span><strong>${s.totalSeats}</strong></div>
            <div class="summary-row"><span>Seats Booked</span><strong>${s.seatsBooked}</strong></div>
            <div class="summary-row"><span>Available Seats</span><strong>${s.availableSeats}</strong></div>
            <div class="summary-row"><span>Total Revenue</span><strong>€${Number(s.totalRevenue).toFixed(2)}</strong></div>
        `;
        document.getElementById("summary-modal").classList.remove("hidden");
    } catch (err) {
        showToast(err.message, "error");
    }
};

window.deleteConcert = async (id) => {
    try {
        await apiFetch(`${API}/concerts/${id}`, { method: "DELETE" });
        showToast("Concert deleted.");
        loadConcerts();
    } catch (err) {
        showToast("Cannot delete concert (it may have existing bookings).", "error");
    }
};

window.cancelBooking = async (id) => {
    try {
        await apiFetch(`${API}/bookings/${id}`, { method: "DELETE" });
        showToast("Booking cancelled.");
        loadBookings(document.getElementById("filter-booking-concert").value);
    } catch (err) {
        showToast(err.message, "error");
    }
};

// ---------- Event Listeners ----------

document.getElementById("btn-close-modal").addEventListener("click", () => {
    document.getElementById("summary-modal").classList.add("hidden");
});

document.getElementById("btn-all-concerts").addEventListener("click", (e) => {
    e.target.classList.add("active-filter");
    document.getElementById("btn-upcoming-concerts").classList.remove("active-filter");
    document.getElementById("filter-artist").value = "";
    loadConcerts(`${API}/concerts`);
});

document.getElementById("btn-upcoming-concerts").addEventListener("click", (e) => {
    e.target.classList.add("active-filter");
    document.getElementById("btn-all-concerts").classList.remove("active-filter");
    document.getElementById("filter-artist").value = "";
    loadConcerts(`${API}/concerts/upcoming`);
});

document.getElementById("filter-artist").addEventListener("change", (e) => {
    const artistId = e.target.value;
    if (artistId) {
        loadConcerts(`${API}/concerts/artist/${artistId}`);
    } else {
        loadConcerts(`${API}/concerts`);
    }
});

document.getElementById("filter-booking-concert").addEventListener("change", (e) => {
    loadBookings(e.target.value);
});

// Toggle forms
document.getElementById("btn-toggle-concert-form").addEventListener("click", () => {
    document.getElementById("concert-form").classList.toggle("hidden");
});
document.getElementById("btn-cancel-concert").addEventListener("click", () => {
    document.getElementById("concert-form").classList.add("hidden");
});

document.getElementById("btn-toggle-booking-form").addEventListener("click", () => {
    document.getElementById("booking-form").classList.toggle("hidden");
});
document.getElementById("btn-cancel-booking").addEventListener("click", () => {
    document.getElementById("booking-form").classList.add("hidden");
});

// Form Submissions
document.getElementById("concert-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const seats = parseInt(document.getElementById("concert-seats").value, 10);
    try {
        await apiFetch(`${API}/concerts`, {
            method: "POST",
            body: JSON.stringify({
                title: document.getElementById("concert-title").value,
                date: document.getElementById("concert-date").value,
                artist: { id: Number(document.getElementById("concert-artist").value) },
                venue: { id: Number(document.getElementById("concert-venue").value) },
                totalSeats: seats,
                availableSeats: seats,
                ticketPrice: parseFloat(document.getElementById("concert-price").value),
            }),
        });
        showToast("Concert created!");
        e.target.reset();
        e.target.classList.add("hidden");
        loadConcerts();
    } catch (err) {
        showToast(err.message, "error");
    }
});

document.getElementById("booking-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
        const created = await apiFetch(`${API}/bookings`, {
            method: "POST",
            body: JSON.stringify({
                customerName: document.getElementById("booking-name").value,
                customerEmail: document.getElementById("booking-email").value,
                concert: { id: Number(document.getElementById("booking-concert").value) },
                numberOfTickets: parseInt(document.getElementById("booking-tickets").value, 10),
            }),
        });
        showToast(`Booked ${created.numberOfTickets} ticket(s) for €${Number(created.totalPrice).toFixed(2)}!`);
        e.target.reset();
        e.target.classList.add("hidden");
        loadBookings();
        loadConcerts();
    } catch (err) {
        showToast(err.message, "error");
    }
});

document.getElementById("artist-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
        await apiFetch(`${API}/artists`, {
            method: "POST",
            body: JSON.stringify({
                name: document.getElementById("artist-name").value,
                genre: document.getElementById("artist-genre").value,
                bio: document.getElementById("artist-bio").value,
            }),
        });
        showToast("Artist added!");
        e.target.reset();
        loadArtistsAndVenues();
    } catch (err) {
        showToast(err.message, "error");
    }
});

document.getElementById("venue-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
        await apiFetch(`${API}/venues`, {
            method: "POST",
            body: JSON.stringify({
                name: document.getElementById("venue-name").value,
                city: document.getElementById("venue-city").value,
                capacity: parseInt(document.getElementById("venue-capacity").value, 10),
            }),
        });
        showToast("Venue added!");
        e.target.reset();
        loadArtistsAndVenues();
    } catch (err) {
        showToast(err.message, "error");
    }
});

// ---------- Init ----------
loadArtistsAndVenues();
loadConcerts();
loadBookings();