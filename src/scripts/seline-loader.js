/*
 * Loads Seline from the attributes of the inline script that runs this file.
 *
 * A page shown inside a frame, such as a blog post's embed of /graph/timeline/?embed, is part of
 * the page around it, so it does not record a page view of its own. Events still go through.
 * The site's headers only allow framing by its own pages (frame-ancestors 'self').
 */
(function () {
  const loader = document.currentScript;
  const script = document.createElement('script');
  script.id = 'seline-script';
  script.src = loader.dataset.src;
  script.async = true;
  script.dataset.apiHost = loader.dataset.apiHost;
  script.dataset.token = loader.dataset.token;
  const embedded = new URLSearchParams(location.search).has('embed') || window.self !== window.top;
  if (embedded) script.dataset.autoPageView = 'false';
  document.head.append(script);
})();
