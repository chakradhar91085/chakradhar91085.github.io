// Each block's parts rise once as it enters. Without this script nothing is hidden.
const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }, { rootMargin: '0px 0px -10% 0px' });
document.querySelectorAll('[data-in]').forEach((el) => { [...el.children].forEach((c, i) => c.style.setProperty('--i', Math.min(i, 4))); io.observe(el); });
