/* NUMERA – kontrol musik latar */
(function () {
  'use strict';
  const N = window.NUMERA;
  const audio = N.$('#background-music');
  const button = N.$('#music-toggle');
  if (!audio || !button) return;

  audio.volume = 0.4;
  audio.loop = true;

  const updateButton = () => {
    const playing = !audio.paused;
    button.textContent = playing ? '⏸️ Jeda Musik' : '🎵 Putar Musik';
    button.setAttribute('aria-label', playing ? 'Jeda musik latar' : 'Putar musik latar');
    button.setAttribute('aria-pressed', String(playing));
    button.title = playing ? 'Jeda musik latar' : 'Putar musik latar';
  };

  button.addEventListener('click', async () => {
    if (!audio.paused) {
      audio.pause();
      return;
    }

    try {
      await audio.play();
    } catch (error) {
      console.error('Musik latar gagal diputar.', error);
      N.toast('Musik latar tidak dapat diputar. Periksa file audio.', 'bad');
    }
  });
  audio.addEventListener('play', updateButton);
  audio.addEventListener('pause', updateButton);
  audio.addEventListener('ended', updateButton);
  updateButton();
})();
