function getCsrfToken() {
  const meta = document.querySelector('meta[name="csrf-token"]');
  return meta ? meta.getAttribute('content') || '' : '';
}

async function toggleLike(btn) {
  const gameId = btn.getAttribute('data-game-id');
  const liked = btn.getAttribute('data-liked') === '1';
  const method = liked ? 'DELETE' : 'POST';
  btn.disabled = true;
  try {
    const res = await fetch(`/api/games/${gameId}/like`, {
      method,
      headers: { 'X-CSRF-Token': getCsrfToken() }
    });
    if (!res.ok) return;
    const data = await res.json();
    btn.setAttribute('data-liked', data.liked ? '1' : '0');
    btn.classList.toggle('is-liked', !!data.liked);
    const countEl = btn.querySelector('.like-count');
    if (countEl) countEl.textContent = data.like_count;
  } finally {
    btn.disabled = false;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const navToggle = document.querySelector('.nav-toggle');
  if (navToggle) {
    navToggle.addEventListener('click', () => {
      const nav = document.getElementById('main-nav');
      if (nav) nav.classList.toggle('open');
    });
  }

  document.addEventListener('click', (e) => {
    const likeBtn = e.target.closest('.like-btn');
    if (likeBtn) {
      toggleLike(likeBtn);
      return;
    }

    const thumb = e.target.closest('[data-lightbox-src]');
    if (thumb) {
      const lb = document.getElementById('lightbox');
      const img = document.getElementById('lightbox-img');
      if (lb && img) {
        img.src = thumb.getAttribute('data-lightbox-src') || '';
        img.alt = thumb.getAttribute('data-lightbox-alt') || '';
        lb.hidden = false;
      }
      return;
    }

    if (e.target.closest('#lightbox')) {
      const lb = document.getElementById('lightbox');
      if (lb) lb.hidden = true;
      return;
    }

    const delMediaBtn = e.target.closest('[data-delete-media-id]');
    if (delMediaBtn) {
      const mediaId = delMediaBtn.getAttribute('data-delete-media-id');
      if (!confirm('Remove this media item?')) return;
      fetch(`/api/admin/media/${mediaId}`, {
        method: 'DELETE',
        headers: { 'X-CSRF-Token': getCsrfToken() }
      }).then((res) => {
        if (res.ok) window.location.reload();
        else alert('Failed to remove media');
      });
    }
  });

  document.addEventListener('submit', async (e) => {
    const confirmForm = e.target.closest('form[data-confirm]');
    if (confirmForm) {
      if (!confirm(confirmForm.getAttribute('data-confirm') || 'Are you sure?')) {
        e.preventDefault();
      }
      return;
    }

    const mediaForm = e.target.closest('form[data-media-upload]');
    if (mediaForm) {
      e.preventDefault();
      const gameId = mediaForm.getAttribute('data-game-id');
      const mediaType = mediaForm.getAttribute('data-media-type');
      const sourceType = mediaForm.getAttribute('data-source-type');
      const fd = new FormData(mediaForm);
      fd.append('media_type', mediaType);
      fd.append('source_type', sourceType);

      const res = await fetch(`/api/admin/games/${gameId}/media`, {
        method: 'POST',
        headers: { 'X-CSRF-Token': getCsrfToken() },
        body: fd
      });
      if (res.ok) {
        window.location.reload();
      } else {
        const err = await res.json().catch(() => ({ error: 'Operation failed' }));
        alert(err.error || 'Operation failed');
      }
    }
  });
});
