// Options page specific functionality

document.addEventListener('DOMContentLoaded', () => {
  // Navigation
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => {
      document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      item.classList.add('active');
      document.getElementById('tab-' + item.dataset.tab).classList.add('active');
    });
  });

  // Column profiles toggle
  const proColumnProfilesInput = document.getElementById('proColumnProfiles');
  const columnProfilesContainer = document.getElementById('columnProfilesContainer');
  if (proColumnProfilesInput && columnProfilesContainer) {
    proColumnProfilesInput.addEventListener('change', () => {
      columnProfilesContainer.style.display = proColumnProfilesInput.checked ? 'block' : 'none';
    });
  }

  // All save buttons trigger the same save function
  document.querySelectorAll('[id^="saveBtn"]').forEach(btn => {
    if (btn.id !== 'saveBtn') {
      btn.addEventListener('click', () => {
        document.getElementById('saveBtn').click();
      });
    }
  });

  // Show notification on save
  const originalSave = document.getElementById('saveBtn');
  if (originalSave) {
    originalSave.addEventListener('click', () => {
      const notification = document.getElementById('saveNotification');
      if (notification) {
        notification.classList.add('show');
        setTimeout(() => notification.classList.remove('show'), 2000);
      }
    });
  }
});
