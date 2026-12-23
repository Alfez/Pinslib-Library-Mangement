const labelTable = (table) => {
  const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
  if (!heads.length) return;
  table.querySelectorAll('tbody tr').forEach((tr) => {
    [...tr.children].forEach((td, i) => {
      if (td.hasAttribute('colspan') || td.dataset.label !== undefined) return;
      td.dataset.label = heads[i] || '';
    });
  });
};

export const startResponsiveTables = () => {
  let queued = false;
  const run = () => {
    queued = false;
    document.querySelectorAll('.overflow-x-auto > table, table.mobile-cards').forEach(labelTable);
  };
  const observer = new MutationObserver(() => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(run);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  run();
};
