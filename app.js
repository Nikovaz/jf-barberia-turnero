/* ==========================================================================
   JF BARBERÍA — Turnero en Vivo (Omnicanal WA / IG / FB · CrocScale IA)
   ========================================================================== */

(() => {
  'use strict';

  // ---- Constants ----
  const SHOP_WHATSAPP = '5491136356494';
  const HOURS = [10, 11, 12, 13, 14, 15, 16, 17, 18]; // 10:00 a 19:00 hs (turnos de 1 hora)
  const STORAGE_KEYS = {
    BARBERS: 'jf_barberia_barbers_v2',
    BOOKINGS: 'jf_barberia_bookings_v2',
    CONFIG: 'jf_barberia_config_v1',
  };
  const CLOSED_DAYS = [0, 1]; // 0 = Domingo, 1 = Lunes (abren Martes a Sábado)

  const CHANNEL_META = {
    whatsapp: { label: 'WhatsApp', short: 'WA', icon: '💬', cls: 'ch-whatsapp' },
    instagram: { label: 'Instagram', short: 'IG', icon: '📸', cls: 'ch-instagram' },
    facebook: { label: 'Facebook', short: 'FB', icon: '📘', cls: 'ch-facebook' },
    web: { label: 'Web', short: 'WEB', icon: '🌐', cls: 'ch-web' },
  };

  const DEFAULT_BARBERS = [
    {
      id: 'bruce',
      name: 'Bruce',
      role: 'Master Barber · Titular',
      avatar: 'assets/barber-bruce.jpg',
      initials: 'BB',
      isTitular: true,
      status: 'active',
    },
    {
      id: 'barber-2',
      name: 'Sillón 2',
      role: 'Próximo Barbero · Listo',
      avatar: '',
      initials: 'B2',
      isTitular: false,
      status: 'ready',
    },
    {
      id: 'barber-3',
      name: 'Sillón 3',
      role: 'Próximo Barbero · Listo',
      avatar: '',
      initials: 'B3',
      isTitular: false,
      status: 'ready',
    },
    {
      id: 'barber-4',
      name: 'Sillón 4',
      role: 'Próximo Barbero · Listo',
      avatar: '',
      initials: 'B4',
      isTitular: false,
      status: 'ready',
    },
  ];

  const DEMO_CLIENTS = [
    { name: 'Lautaro A.', phone: '11 6420-1915', service: 'Servicio VIP Granate' },
    { name: 'Marcelino M.', phone: '11 5832-9010', service: 'Corte Clásico / Fade' },
    { name: 'Ramiro C.', phone: '11 4910-7741', service: 'Corte + Barba Completo' },
    { name: 'Felipe P.', phone: '11 3340-2219', service: 'Corte Clásico / Fade' },
    { name: 'Eduardo S.', phone: '11 6112-8840', service: 'Perfilado y Ritual de Barba' },
    { name: 'Nahuel L.', phone: '11 5029-4431', service: 'Corte + Barba Completo' },
    { name: 'Agustín B.', phone: '11 4781-3102', service: 'Servicio VIP Granate' },
    { name: 'Tomás R.', phone: '11 6988-5521', service: 'Corte Clásico / Fade' },
  ];

  // ---- State ----
  let state = {
    view: 'booking',
    barbers: [],
    bookings: [],
    selectedBarberId: 'bruce',
    selectedDate: toISODate(getNextOpenDays(1)[0]),
    pendingSlotHour: null,
    lastBookedKey: null,
    config: { supabaseUrl: '', supabaseKey: '', n8nWebhook: '' },
    supabaseClient: null,
    realtimeChannel: null,
  };

  // ---- Date Helpers (Argentina local · Martes a Sábado) ----
  function isOpenDay(date) {
    return !CLOSED_DAYS.includes(date.getDay());
  }

  function toISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getNextOpenDays(count = 12) {
    const days = [];
    const base = new Date();
    base.setHours(12, 0, 0, 0);
    let offset = 0;
    while (days.length < count && offset < 45) {
      const d = new Date(base);
      d.setDate(base.getDate() + offset);
      if (isOpenDay(d)) {
        days.push(d);
      }
      offset++;
    }
    return days;
  }

  function formatLongDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d, 12, 0, 0);
    const str = dt.toLocaleDateString('es-AR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  function formatHourRange(hour) {
    const start = `${String(hour).padStart(2, '0')}:00`;
    const end = `${String(hour + 1).padStart(2, '0')}:00`;
    return `${start} — ${end}`;
  }

  function formatHourShort(hour) {
    return `${String(hour).padStart(2, '0')}:00`;
  }

  function maskNameForPublic(fullName) {
    const parts = (fullName || 'Cliente').trim().split(/\s+/);
    if (parts.length === 1) return parts[0];
    return `${parts[0]} ${parts[1][0].toUpperCase()}.`;
  }

  // ---- Storage & Seed ----
  function loadLocalState() {
    try {
      const savedBarbers = JSON.parse(localStorage.getItem(STORAGE_KEYS.BARBERS) || 'null');
      state.barbers = Array.isArray(savedBarbers) && savedBarbers.length === 4
        ? savedBarbers
        : structuredClone(DEFAULT_BARBERS);
    } catch {
      state.barbers = structuredClone(DEFAULT_BARBERS);
    }

    try {
      const savedConfig = JSON.parse(localStorage.getItem(STORAGE_KEYS.CONFIG) || 'null');
      if (savedConfig) state.config = { ...state.config, ...savedConfig };
    } catch {
      // ignore
    }

    try {
      const savedBookings = JSON.parse(localStorage.getItem(STORAGE_KEYS.BOOKINGS) || 'null');
      if (Array.isArray(savedBookings) && savedBookings.length > 0) {
        state.bookings = savedBookings;
      } else {
        state.bookings = createSeedBookings();
        saveLocalBookings();
      }
    } catch {
      state.bookings = createSeedBookings();
    }
  }

  function createSeedBookings() {
    const openDays = getNextOpenDays(2);
    const firstOpen = toISODate(openDays[0]);
    const secondOpen = toISODate(openDays[1] || openDays[0]);

    return [
      {
        id: 'seed-1',
        barber_id: 'bruce',
        date: firstOpen,
        hour: 11,
        client_name: 'Lautaro A.',
        client_phone: '11 6420-1915',
        service: 'Servicio VIP Granate',
        channel: 'whatsapp',
        notes: 'Fade medio + navaja',
        created_at: new Date().toISOString(),
      },
      {
        id: 'seed-2',
        barber_id: 'bruce',
        date: firstOpen,
        hour: 14,
        client_name: 'Marcelino M.',
        client_phone: '11 5832-9010',
        service: 'Corte + Barba Completo',
        channel: 'instagram',
        notes: 'Reservado por DM',
        created_at: new Date().toISOString(),
      },
      {
        id: 'seed-3',
        barber_id: 'bruce',
        date: firstOpen,
        hour: 16,
        client_name: 'Ramiro C.',
        client_phone: '11 4910-7741',
        service: 'Corte Clásico / Fade',
        channel: 'facebook',
        notes: 'Bot Messenger',
        created_at: new Date().toISOString(),
      },
      {
        id: 'seed-4',
        barber_id: 'barber-2',
        date: firstOpen,
        hour: 12,
        client_name: 'Felipe P.',
        client_phone: '11 3340-2219',
        service: 'Corte Clásico / Fade',
        channel: 'whatsapp',
        notes: '',
        created_at: new Date().toISOString(),
      },
      {
        id: 'seed-5',
        barber_id: 'bruce',
        date: secondOpen,
        hour: 15,
        client_name: 'Agustín B.',
        client_phone: '11 4781-3102',
        service: 'Servicio VIP Granate',
        channel: 'web',
        notes: '',
        created_at: new Date().toISOString(),
      },
    ];
  }

  function saveLocalBarbers() {
    localStorage.setItem(STORAGE_KEYS.BARBERS, JSON.stringify(state.barbers));
  }

  function saveLocalBookings() {
    localStorage.setItem(STORAGE_KEYS.BOOKINGS, JSON.stringify(state.bookings));
  }

  function saveLocalConfig() {
    localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(state.config));
  }

  // ---- Supabase Realtime Connector ----
  async function initSupabaseIfConfigured() {
    const { supabaseUrl, supabaseKey } = state.config;
    const badge = document.getElementById('connection-mode-badge');
    const pillText = document.getElementById('live-pill-text');

    if (state.realtimeChannel && state.supabaseClient) {
      try {
        await state.supabaseClient.removeChannel(state.realtimeChannel);
      } catch {
        // ignore
      }
      state.realtimeChannel = null;
    }

    if (!supabaseUrl || !supabaseKey || !window.supabase) {
      state.supabaseClient = null;
      if (badge) {
        badge.textContent = 'Modo Demo Local';
        badge.className = 'badge-demo';
      }
      if (pillText) pillText.textContent = 'EN VIVO · DEMO BOT WA / IG / FB';
      return;
    }

    try {
      state.supabaseClient = window.supabase.createClient(supabaseUrl, supabaseKey);
      const { data, error } = await state.supabaseClient
        .from('jf_appointments')
        .select('*')
        .gte('date', toISODate(new Date()))
        .order('hour', { ascending: true });

      if (error) throw error;

      if (Array.isArray(data)) {
        state.bookings = data;
      }

      state.realtimeChannel = state.supabaseClient
        .channel('jf-appointments-live')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'jf_appointments' },
          (payload) => handleRealtimeEvent(payload)
        )
        .subscribe();

      if (badge) {
        badge.textContent = 'Conectado · Supabase Realtime';
        badge.className = 'badge-live';
      }
      if (pillText) pillText.textContent = 'EN VIVO · SUPABASE REALTIME';
      showToast('🔌 Conectado a Supabase Realtime. Los turnos del bot aparecen al instante.');
      renderAll();
    } catch (err) {
      console.error('Supabase error:', err);
      state.supabaseClient = null;
      showToast('⚠ No se pudo conectar a Supabase. Seguimos en Modo Demo Local.');
    }
  }

  function handleRealtimeEvent(payload) {
    const { eventType, new: newRow, old: oldRow } = payload;
    if (eventType === 'INSERT' && newRow) {
      const exists = state.bookings.some((b) => b.id === newRow.id);
      if (!exists) {
        state.bookings.push(newRow);
        state.lastBookedKey = `${newRow.barber_id}-${newRow.date}-${newRow.hour}`;
        const ch = CHANNEL_META[newRow.channel] || CHANNEL_META.web;
        const barber = getBarber(newRow.barber_id);
        showToast(
          `${ch.icon} Nuevo turno vía ${ch.label}: ${newRow.client_name} con ${barber?.name || 'Barbero'} a las ${formatHourShort(newRow.hour)}`
        );
      }
    } else if (eventType === 'DELETE' && oldRow) {
      state.bookings = state.bookings.filter((b) => b.id !== oldRow.id);
    } else if (eventType === 'UPDATE' && newRow) {
      state.bookings = state.bookings.map((b) => (b.id === newRow.id ? newRow : b));
    }
    renderAll();
  }

  // ---- Data Accessors ----
  function getBarber(id) {
    return state.barbers.find((b) => b.id === id) || state.barbers[0];
  }

  function findBooking(barberId, date, hour) {
    return state.bookings.find(
      (b) => b.barber_id === barberId && b.date === date && Number(b.hour) === Number(hour)
    );
  }

  function countFreeSlots(barberId, date) {
    const taken = state.bookings.filter(
      (b) => b.barber_id === barberId && b.date === date
    ).length;
    return Math.max(0, HOURS.length - taken);
  }

  async function addBooking(booking) {
    if (findBooking(booking.barber_id, booking.date, booking.hour)) {
      showToast('Ese horario ya fue tomado recién. Elegí otro disponible.');
      return false;
    }

    if (state.supabaseClient) {
      const { data, error } = await state.supabaseClient
        .from('jf_appointments')
        .insert([booking])
        .select()
        .single();
      if (error) {
        console.error(error);
        showToast('Error guardando en Supabase. Revisá permisos o conexión.');
        return false;
      }
      if (data && !state.bookings.some((b) => b.id === data.id)) {
        state.bookings.push(data);
      }
    } else {
      const localRecord = {
        ...booking,
        id: `loc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        created_at: new Date().toISOString(),
      };
      state.bookings.push(localRecord);
      saveLocalBookings();
    }

    state.lastBookedKey = `${booking.barber_id}-${booking.date}-${booking.hour}`;

    // Trigger n8n webhook if configured
    if (state.config.n8nWebhook) {
      fetch(state.config.n8nWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event: 'new_booking',
          shop: 'JF Barbería',
          barber_name: getBarber(booking.barber_id)?.name,
          ...booking,
        }),
      }).catch((e) => console.warn('n8n webhook warning:', e));
    }

    renderAll();
    return true;
  }

  async function deleteBooking(bookingId) {
    if (state.supabaseClient) {
      const { error } = await state.supabaseClient
        .from('jf_appointments')
        .delete()
        .eq('id', bookingId);
      if (error) {
        showToast('No se pudo eliminar en Supabase.');
        return;
      }
    }
    state.bookings = state.bookings.filter((b) => b.id !== bookingId);
    saveLocalBookings();
    renderAll();
    showToast('Turno liberado correctamente.');
  }

  // ---- Omnichannel Bot Simulator ----
  async function simulateBotBooking(preferredChannel = null) {
    const channels = ['whatsapp', 'instagram', 'facebook'];
    const channel = preferredChannel || channels[Math.floor(Math.random() * channels.length)];

    // Prefer selected barber & selected date so user sees it instantly
    let targetBarberId = state.selectedBarberId;
    let freeHours = HOURS.filter((h) => !findBooking(targetBarberId, state.selectedDate, h));

    if (freeHours.length === 0) {
      for (const b of state.barbers) {
        const fh = HOURS.filter((h) => !findBooking(b.id, state.selectedDate, h));
        if (fh.length > 0) {
          targetBarberId = b.id;
          freeHours = fh;
          break;
        }
      }
    }

    if (freeHours.length === 0) {
      showToast('Todos los turnos de hoy están completos. Cambiá de día o reiniciá la demo.');
      return;
    }

    const hour = freeHours[Math.floor(Math.random() * freeHours.length)];
    const sample = DEMO_CLIENTS[Math.floor(Math.random() * DEMO_CLIENTS.length)];
    const barber = getBarber(targetBarberId);
    const ch = CHANNEL_META[channel];

    const ok = await addBooking({
      barber_id: targetBarberId,
      date: state.selectedDate,
      hour,
      client_name: sample.name,
      client_phone: sample.phone,
      service: sample.service,
      channel,
      notes: `Agendado automáticamente por Bot ${ch.label}`,
    });

    if (ok) {
      showToast(
        `${ch.icon} Bot ${ch.label}: ${sample.name} reservó con ${barber.name} a las ${formatHourShort(hour)} hs`
      );
    }
  }

  // ---- Rendering ----
  function renderAvatarInner(barber) {
    if (barber.avatar) {
      return `<img src="${barber.avatar}" alt="${escapeHtml(barber.name)}" class="barber-avatar" />`;
    }
    const initials = (barber.initials || barber.name.slice(0, 2)).toUpperCase();
    return `
      <div class="barber-avatar-placeholder">
        ${escapeHtml(initials)}
        <span>JF BARBER</span>
      </div>
    `;
  }

  function renderBarbers() {
    const grid = document.getElementById('barbers-grid');
    const countLabel = document.getElementById('barber-count-label');
    const activeCount = state.barbers.filter((b) => b.status === 'active').length;
    const readyCount = state.barbers.length - activeCount;

    if (countLabel) {
      countLabel.textContent = `${activeCount} titular${activeCount !== 1 ? 'es' : ''} activo${activeCount !== 1 ? 's' : ''} · ${readyCount} sillones listos para incorporar`;
    }

    grid.innerHTML = state.barbers
      .map((barber) => {
        const selected = barber.id === state.selectedBarberId ? 'selected' : '';
        const freeToday = countFreeSlots(barber.id, state.selectedDate);
        const statusCls = barber.status === 'active' ? 'status-active' : 'status-ready';
        const statusLabel =
          barber.status === 'active'
            ? `${freeToday} libres hoy`
            : `Listo · ${freeToday} libres`;

        return `
          <button type="button" class="barber-card ${selected}" data-barber-id="${barber.id}">
            <div class="barber-avatar-ring">
              ${renderAvatarInner(barber)}
              ${barber.isTitular ? '<span class="barber-crown" title="Barbero Titular">♛</span>' : ''}
            </div>
            <div class="barber-name">${escapeHtml(barber.name)}</div>
            <div class="barber-role">${escapeHtml(barber.role)}</div>
            <span class="barber-status-pill ${statusCls}">${statusLabel}</span>
          </button>
        `;
      })
      .join('');

    grid.querySelectorAll('.barber-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedBarberId = btn.dataset.barberId;
        renderAll();
      });
    });
  }

  function renderDateStrip() {
    const strip = document.getElementById('date-strip');
    const label = document.getElementById('selected-date-label');
    if (label) label.textContent = `${formatLongDate(state.selectedDate)} · Dom y Lun cerrado`;

    const days = getNextOpenDays(12);
    const todayIso = toISODate(new Date());
    const tomorrowDt = new Date();
    tomorrowDt.setDate(tomorrowDt.getDate() + 1);
    const tomorrowIso = toISODate(tomorrowDt);

    strip.innerHTML = days
      .map((d) => {
        const iso = toISODate(d);
        const selected = iso === state.selectedDate ? 'selected' : '';
        const weekday =
          iso === todayIso
            ? 'HOY'
            : iso === tomorrowIso
            ? 'MAÑANA'
            : d.toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '');
        const dayNum = d.getDate();
        const free = countFreeSlots(state.selectedBarberId, iso);

        return `
          <button type="button" class="date-chip ${selected}" data-date="${iso}">
            <span class="d-weekday">${weekday}</span>
            <span class="d-num">${dayNum}</span>
            <span class="d-free">${free} libres</span>
          </button>
        `;
      })
      .join('');

    strip.querySelectorAll('.date-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.selectedDate = chip.dataset.date;
        renderAll();
      });
    });
  }

  function renderSlots() {
    const grid = document.getElementById('slots-grid');
    const heading = document.getElementById('active-barber-heading');
    const barber = getBarber(state.selectedBarberId);

    if (heading) heading.textContent = `con ${barber.name}`;

    grid.innerHTML = HOURS.map((hour) => {
      const booking = findBooking(state.selectedBarberId, state.selectedDate, hour);
      const key = `${state.selectedBarberId}-${state.selectedDate}-${hour}`;
      const flash = state.lastBookedKey === key ? 'just-booked' : '';

      if (booking) {
        const ch = CHANNEL_META[booking.channel] || CHANNEL_META.web;
        return `
          <div class="slot-card booked ${flash}">
            <div class="slot-top">
              <span class="slot-time">${formatHourRange(hour)}</span>
              <span class="channel-badge ${ch.cls}">${ch.icon} ${ch.label}</span>
            </div>
            <div class="slot-bottom">
              <div>
                <div class="slot-client">Reservado · ${escapeHtml(maskNameForPublic(booking.client_name))}</div>
                <div class="slot-service-sub">${escapeHtml(booking.service || 'Corte 1 hs')}</div>
              </div>
            </div>
          </div>
        `;
      }

      return `
        <button type="button" class="slot-card free" data-hour="${hour}">
          <div class="slot-top">
            <span class="slot-time">${formatHourRange(hour)}</span>
            <span class="slot-duration">1 hora</span>
          </div>
          <div class="slot-bottom">
            <span class="slot-service-sub">Disponible con ${escapeHtml(barber.name)}</span>
            <span class="slot-cta">Reservar →</span>
          </div>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('.slot-card.free').forEach((btn) => {
      btn.addEventListener('click', () => openBookingModal(Number(btn.dataset.hour)));
    });
  }

  function renderBoard() {
    const container = document.getElementById('board-columns');
    const dateTitle = document.getElementById('board-date-title');
    if (dateTitle) dateTitle.textContent = formatLongDate(state.selectedDate);

    container.innerHTML = state.barbers
      .map((barber) => {
        const slotsHtml = HOURS.map((hour) => {
          const booking = findBooking(barber.id, state.selectedDate, hour);
          if (booking) {
            const ch = CHANNEL_META[booking.channel] || CHANNEL_META.web;
            return `
              <div class="board-slot booked">
                <span class="board-slot-time">${formatHourShort(hour)}</span>
                <span class="board-slot-info">${escapeHtml(booking.client_name)}</span>
                <span class="channel-badge ${ch.cls}">${ch.short}</span>
              </div>
            `;
          }
          return `
            <div class="board-slot">
              <span class="board-slot-time">${formatHourShort(hour)}</span>
              <span class="board-slot-info board-slot-free">Disponible</span>
            </div>
          `;
        }).join('');

        return `
          <div class="board-col">
            <div class="board-col-head">
              <div class="board-avatar-ring">
                ${renderAvatarInner(barber)}
              </div>
              <div class="barber-name">${escapeHtml(barber.name)}</div>
              <div class="barber-role">${escapeHtml(barber.role)}</div>
            </div>
            <div class="board-col-slots">${slotsHtml}</div>
          </div>
        `;
      })
      .join('');
  }

  function renderAdmin() {
    const adminDate = document.getElementById('admin-selected-date');
    if (adminDate) adminDate.textContent = formatLongDate(state.selectedDate);

    // 1. Barbers Editor
    const barbersList = document.getElementById('admin-barbers-list');
    barbersList.innerHTML = state.barbers
      .map((b, idx) => {
        const thumb = b.avatar
          ? `<img src="${b.avatar}" alt="${escapeHtml(b.name)}" class="admin-barber-thumb" />`
          : `<div class="admin-barber-thumb" style="display:grid;place-items:center;background:#1d1216;color:#f3d57b;font-weight:800;">${escapeHtml(b.initials || 'B')}</div>`;

        return `
          <div class="admin-barber-row" data-idx="${idx}">
            ${thumb}
            <div class="admin-barber-fields">
              <input type="text" class="input-dark js-b-name" value="${escapeHtml(b.name)}" placeholder="Nombre del barbero" />
              <input type="text" class="input-dark js-b-role" value="${escapeHtml(b.role)}" placeholder="Rol / Especialidad" />
            </div>
            <div class="admin-barber-actions">
              <label class="upload-label">
                📷 Foto
                <input type="file" accept="image/*" class="js-b-file" />
              </label>
            </div>
          </div>
        `;
      })
      .join('');

    barbersList.querySelectorAll('.admin-barber-row').forEach((row) => {
      const idx = Number(row.dataset.idx);
      const nameInput = row.querySelector('.js-b-name');
      const roleInput = row.querySelector('.js-b-role');
      const fileInput = row.querySelector('.js-b-file');

      nameInput.addEventListener('change', () => {
        const val = nameInput.value.trim() || `Barbero ${idx + 1}`;
        state.barbers[idx].name = val;
        state.barbers[idx].initials = val.slice(0, 2).toUpperCase();
        state.barbers[idx].status = 'active';
        saveLocalBarbers();
        renderAll();
        showToast(`Barbero actualizado: ${val}`);
      });

      roleInput.addEventListener('change', () => {
        state.barbers[idx].role = roleInput.value.trim() || 'Barbero';
        saveLocalBarbers();
        renderAll();
      });

      fileInput.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          state.barbers[idx].avatar = reader.result;
          state.barbers[idx].status = 'active';
          saveLocalBarbers();
          renderAll();
          showToast(`Foto actualizada para ${state.barbers[idx].name}`);
        };
        reader.readAsDataURL(file);
      });
    });

    // 2. Filter Dropdown
    const filterEl = document.getElementById('admin-barber-filter');
    const prevFilter = filterEl.value || 'all';
    filterEl.innerHTML =
      `<option value="all">Todos los barberos</option>` +
      state.barbers
        .map((b) => `<option value="${b.id}">${escapeHtml(b.name)}</option>`)
        .join('');
    filterEl.value = prevFilter;

    // 3. Bookings List
    renderAdminBookingsTable();

    // 4. Config Inputs
    document.getElementById('cfg-supabase-url').value = state.config.supabaseUrl || '';
    document.getElementById('cfg-supabase-key').value = state.config.supabaseKey || '';
    document.getElementById('cfg-n8n-webhook').value = state.config.n8nWebhook || '';
  }

  function renderAdminBookingsTable() {
    const table = document.getElementById('admin-bookings-table');
    const filterVal = document.getElementById('admin-barber-filter').value || 'all';

    const list = state.bookings
      .filter(
        (b) =>
          b.date === state.selectedDate &&
          (filterVal === 'all' || b.barber_id === filterVal)
      )
      .sort((a, b) => Number(a.hour) - Number(b.hour));

    if (list.length === 0) {
      table.innerHTML = `<p class="admin-desc" style="margin:0;">No hay turnos cargados para este filtro todavía. Probá simular uno con el Bot arriba.</p>`;
      return;
    }

    table.innerHTML = list
      .map((item) => {
        const barber = getBarber(item.barber_id);
        const ch = CHANNEL_META[item.channel] || CHANNEL_META.web;
        return `
          <div class="booking-row">
            <div class="booking-row-main">
              <strong>${formatHourRange(item.hour)}</strong>
              <span class="channel-badge ${ch.cls}">${ch.icon} ${ch.label}</span>
              <span><strong>${escapeHtml(barber.name)}</strong> · ${escapeHtml(item.client_name)} (${escapeHtml(item.client_phone || 'Sin tel')})</span>
              <span class="slot-service-sub">${escapeHtml(item.service || '')}</span>
            </div>
            <button type="button" class="btn-danger-sm" data-del-id="${item.id}">Liberar turno</button>
          </div>
        `;
      })
      .join('');

    table.querySelectorAll('[data-del-id]').forEach((btn) => {
      btn.addEventListener('click', () => deleteBooking(btn.dataset.delId));
    });
  }

  function renderAll() {
    renderBarbers();
    renderDateStrip();
    renderSlots();
    renderBoard();
    renderAdmin();
  }

  // ---- Booking Modal ----
  function openBookingModal(hour) {
    state.pendingSlotHour = hour;
    const barber = getBarber(state.selectedBarberId);
    const modal = document.getElementById('booking-modal');
    const img = document.getElementById('modal-barber-img');
    const title = document.getElementById('modal-title');
    const summary = document.getElementById('modal-slot-summary');

    img.src = barber.avatar || 'assets/logo-jf.jpg';
    img.alt = barber.name;
    title.textContent = `Turno con ${barber.name}`;
    summary.textContent = `${formatLongDate(state.selectedDate)} · ${formatHourRange(hour)} hs`;

    document.getElementById('modal-form-view').hidden = false;
    document.getElementById('modal-success-view').hidden = true;
    document.getElementById('booking-form').reset();

    modal.hidden = false;
  }

  function closeBookingModal() {
    document.getElementById('booking-modal').hidden = true;
    state.pendingSlotHour = null;
  }

  // ---- Toasts & Utilities ----
  function showToast(message) {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateX(20px)';
      el.style.transition = 'all 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 4500);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function startClock() {
    const el = document.getElementById('live-clock');
    const tick = () => {
      if (!el) return;
      el.textContent = new Date().toLocaleTimeString('es-AR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    };
    tick();
    setInterval(tick, 1000);
  }

  // ---- Event Wiring ----
  function bindEvents() {
    // View tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.view;
        state.view = target;
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.view-section').forEach((sec) => {
          sec.classList.toggle('active', sec.id === `view-${target}`);
        });
      });
    });

    // Quick bot simulators
    document.getElementById('btn-quick-sim').addEventListener('click', () => simulateBotBooking());
    document.getElementById('btn-board-sim').addEventListener('click', () => simulateBotBooking());
    document.querySelectorAll('[data-sim-channel]').forEach((btn) => {
      btn.addEventListener('click', () => simulateBotBooking(btn.dataset.simChannel));
    });

    document.getElementById('btn-reset-demo').addEventListener('click', () => {
      state.bookings = createSeedBookings();
      saveLocalBookings();
      renderAll();
      showToast('Demo reiniciada con turnos de ejemplo.');
    });

    // Admin filter
    document.getElementById('admin-barber-filter').addEventListener('change', renderAdminBookingsTable);

    // Modal controls
    document.getElementById('modal-close').addEventListener('click', closeBookingModal);
    document.getElementById('btn-success-done').addEventListener('click', closeBookingModal);
    document.getElementById('booking-modal').addEventListener('click', (e) => {
      if (e.target.id === 'booking-modal') closeBookingModal();
    });

    // Booking form submit
    document.getElementById('booking-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const hour = state.pendingSlotHour;
      if (hour === null) return;

      const name = document.getElementById('booking-name').value.trim();
      const phone = document.getElementById('booking-phone').value.trim();
      const service = document.getElementById('booking-service').value;
      const notes = document.getElementById('booking-notes').value.trim();
      const barber = getBarber(state.selectedBarberId);

      const ok = await addBooking({
        barber_id: barber.id,
        date: state.selectedDate,
        hour,
        client_name: name,
        client_phone: phone,
        service,
        channel: 'web',
        notes,
      });

      if (!ok) return;

      const summaryText = `${name}, tu turno con ${barber.name} quedó confirmado para el ${formatLongDate(state.selectedDate)} de ${formatHourRange(hour)} hs (${service}).`;
      document.getElementById('success-details').textContent = summaryText;

      const waText = encodeURIComponent(
        `Hola JF Barbería! Confirmé mi turno en el turnero web:\n✂ Barbero: ${barber.name}\n📅 Día: ${formatLongDate(state.selectedDate)}\n🕙 Horario: ${formatHourRange(hour)} hs\n💈 Servicio: ${service}\n👤 Nombre: ${name}`
      );
      document.getElementById('btn-wa-confirm').href = `https://wa.me/${SHOP_WHATSAPP}?text=${waText}`;

      document.getElementById('modal-form-view').hidden = true;
      document.getElementById('modal-success-view').hidden = false;
      showToast(`🌐 Nuevo turno Web: ${name} con ${barber.name} a las ${formatHourShort(hour)} hs`);
    });

    // Supabase + n8n config form
    document.getElementById('config-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      state.config = {
        supabaseUrl: document.getElementById('cfg-supabase-url').value.trim(),
        supabaseKey: document.getElementById('cfg-supabase-key').value.trim(),
        n8nWebhook: document.getElementById('cfg-n8n-webhook').value.trim(),
      };
      saveLocalConfig();
      await initSupabaseIfConfigured();
    });

    document.getElementById('btn-clear-config').addEventListener('click', async () => {
      state.config = { supabaseUrl: '', supabaseKey: '', n8nWebhook: '' };
      saveLocalConfig();
      loadLocalState();
      await initSupabaseIfConfigured();
      renderAll();
      showToast('Volviste al Modo Demo Local.');
    });
  }

  // ---- Init ----
  function init() {
    loadLocalState();
    bindEvents();
    renderAll();
    startClock();
    initSupabaseIfConfigured();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
