// Où tourne le site ? Les applis s'annoncent par <html data-au-app="desktop|ios|android">
// (ajouté par leurs scripts de préparation). Sur iPhone/iPad et Android, l'appli ne montre que
// les musiques importées, le Blind Test et l'Atelier (décision d'Iloan, 16 novembre 2026).
// ?au-app=ios|android|desktop dans l'adresse : simulation pour les essais dans un navigateur.
const flag = document.documentElement.dataset.auApp || new URLSearchParams(location.search).get('au-app') || '';
export const app = ['desktop', 'ios', 'android'].includes(flag) ? flag : (window.Capacitor?.getPlatform?.() === 'ios' ? 'ios' : window.Capacitor?.getPlatform?.() === 'android' ? 'android' : '');
export const inApp = !!app;
/** Ancienne appli iPhone : uniquement les musiques importées. */
// 26.1 : l'appli Android retrouve tout le site (décision d'Iloan) ; seule l'ancienne appli iPhone 2.5.0 reste limitée.
export const localOnly = app === 'ios';
/** Site ajouté à l'écran d'accueil (iPhone/Android) : les données y sont mieux protégées. */
export const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ua = navigator.userAgent;
export const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
export const isAndroid = /Android/.test(ua);
export const isPhone = isIOS || isAndroid;
/** 27.0 : appareil Apple (effet verre). null = appareil impossible à reconnaître, on demande alors à la personne. */
export const isApple = isIOS || /Macintosh|Mac OS X/.test(ua) ? true : /Windows|Android|Linux|X11|CrOS|TV|PlayStation|Tizen/i.test(ua) ? false : null;
/** 27.0 : télévision (appli télé ou navigateur d'une télé). */
export const isTV = /\bTV\b|SMART-?TV|Tizen|Web0S|webOS|HbbTV|BRAVIA|GoogleTV|CrKey|\bAFT[A-Z]/i.test(ua) && !/iPhone|iPad/.test(ua);
/** Noms des plateformes, identiques partout (résumé, nouveautés, Studio). */
export const PLATFORM_NAMES = { 'web-pc': 'Site sur ordinateur', 'web-mobile': 'Site sur téléphone', 'desktop-pc': 'Appli Windows', android: 'Appli Android', tv: 'Appli télé', ios: 'iPhone et iPad', ps4: 'PS4' };
if (localOnly) document.documentElement.dataset.localOnly = 'on';
