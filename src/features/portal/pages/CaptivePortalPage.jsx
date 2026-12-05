import React, { useCallback, useState, useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { portalService } from '../../../services/portalService';
import { 
  Wifi, 
  Smartphone, 
  CheckCircle2, 
  Clock, 
  Zap, 
  ShieldCheck, 
  Loader2, 
  Copy, 
  Check, 
  AlertCircle
} from 'lucide-react';

export default function CaptivePortalPage() {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();

  // Extraction des paramètres transmis automatiquement par le routeur MikroTik
  const mac = searchParams.get('mac') || '';
  const ip = searchParams.get('ip') || '';
  const linkLogin = (() => {
    const candidate = searchParams.get('link-login');
    const allowedHosts = (import.meta.env.VITE_MIKROTIK_LOGIN_HOSTS || '')
      .split(',')
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean);

    if (!candidate || allowedHosts.length === 0) return '';

    try {
      const loginUrl = new URL(candidate);
      if (loginUrl.protocol !== 'https:' || !allowedHosts.includes(loginUrl.hostname.toLowerCase())) return '';
      return loginUrl.href;
    } catch {
      return '';
    }
  })();

  const [portalData, setPortalData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const paymentReference = searchParams.get('reference');
  const [activePaymentReference, setActivePaymentReference] = useState('');

  // État du formulaire d'achat
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [phone, setPhone] = useState(() => (
    paymentReference
      ? sessionStorage.getItem(`pending-payment-phone:${paymentReference}`) || ''
      : ''
  ));
  const [network, setNetwork] = useState('mtn_cm');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [customerFirstName, setCustomerFirstName] = useState('');
  const [customerLastName, setCustomerLastName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('clientsanda@gmail.com');
  const [planPage, setPlanPage] = useState(0);
  const [step, setStep] = useState('SELECT_PLAN'); // SELECT_PLAN | PAYING | SUCCESS
  const [whatsappConsent, setWhatsappConsent] = useState(false);
  const [whatsappStatus, setWhatsappStatus] = useState('');
  const [ticketDeliveryPhone, setTicketDeliveryPhone] = useState('');

  // État après paiement réussi
  const [credentials, setCredentials] = useState(null);
  const [copied, setCopied] = useState(false);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentStatusRetryDelay, setPaymentStatusRetryDelay] = useState(0);
  const plans = portalData?.plans || [];
  const planPageCount = Math.ceil(plans.length / 4);
  const visiblePlans = plans.slice(planPage * 4, planPage * 4 + 4);
  const totalToPay = selectedPlan ? Math.round(Number(selectedPlan.price) * 1.005) : 0;

  // Charger les forfaits et infos de la zone
  useEffect(() => {
    const fetchPortal = async () => {
      setLoading(true);
      try {
        const data = await portalService.getPortalInfo(slug);
        setPortalData(data);
        setPlanPage(0);
        if (data.plans && data.plans.length > 0) {
          setSelectedPlan(data.plans[0]);
        }
      } catch (err) {
        setError("Impossible de charger les forfaits pour cette zone WiFi.");
      } finally {
        setLoading(false);
      }
    };
    fetchPortal();
  }, [slug]);

  useEffect(() => {
    if (!portalData?.zone) return;
    setCustomerFirstName(portalData.zone.name || '');
    setCustomerLastName(portalData.zone.owner || '');
  }, [portalData]);

  // Gestion de la commande & paiement
  const handlePayment = async (e) => {
    e.preventDefault();
    if (!selectedPlan) return;

    setPaymentLoading(true);
    setError('');

    try {
      const res = await portalService.initiatePayment({
        zoneId: portalData?.zone?._id || portalData?.zone?.id,
        planId: selectedPlan._id || selectedPlan.id,
        phone,
        network,
        whatsappPhone,
        firstName: customerFirstName,
        lastName: customerLastName,
        email: customerEmail,
        mac,
        ip
      });
      if (res.reference) {
        sessionStorage.setItem(`pending-payment-phone:${res.reference}`, phone);
        setActivePaymentReference(res.reference);
      }

      if (res.payment_url) {
        const checkoutUrl = new URL(res.payment_url);
        if (checkoutUrl.protocol !== 'https:') {
          throw new Error('Adresse de paiement SasPay invalide.');
        }
        setStep('PAYING');
        window.location.assign(checkoutUrl.href);
      } else {
        setStep('PAYING');
        setPaymentLoading(true);
      }
    } catch (err) {
      const recoveryReference = err.response?.data?.reference;
      if (recoveryReference) {
        const retryAfter = Number(err.response.headers?.['retry-after'] || 0);
        setPaymentStatusRetryDelay(Math.max(0, retryAfter * 1000));
        setActivePaymentReference(recoveryReference);
        setStep('PAYING');
        setPaymentLoading(true);
        return;
      }
      setError(err.response?.data?.error || err.message || "Échec de l'initialisation du paiement.");
      setPaymentLoading(false);
    }
  };

  const pollTransactionStatus = useCallback((txId, initialDelay = 0) => {
    let attempts = 0;
    let paymentCompleted = false;
    let timeoutId;
    let active = true;
    const checkStatus = async () => {
      if (!active) return;
      attempts += 1;
      let retryDelay = 5000;
      try {
        const res = await portalService.checkPaymentStatus(txId);
        if (!active) return;
        if (res.payment_url) {
          const checkoutUrl = new URL(res.payment_url);
          if (checkoutUrl.protocol === 'https:') window.location.assign(checkoutUrl.href);
          active = false;
          return;
        }
        if (res.status === 'complete') {
          paymentCompleted = true;
          sessionStorage.removeItem(`pending-payment-phone:${txId}`);
          setCredentials(res.credentials || res.ticket);
          setWhatsappStatus(res.whatsapp_status || 'not_configured');
          setTicketDeliveryPhone(res.whatsapp_phone || '');
          setStep('SUCCESS');
          setPaymentLoading(false);
          if (['sent', 'not_configured'].includes(res.whatsapp_status)) {
            active = false;
            return;
          }
        } else if (res.status === 'failed') {
          active = false;
          sessionStorage.removeItem(`pending-payment-phone:${txId}`);
          setError("Paiement échoué ou annulé sur votre téléphone.");
          setStep('SELECT_PLAN');
          setPaymentLoading(false);
        }
      } catch (err) {
        console.error('Échec de vérification du paiement:', err);
        if (err.response?.status === 429) {
          const retryAfter = Number(err.response.headers?.['retry-after'] || 15);
          retryDelay = Math.max(15, Number.isFinite(retryAfter) ? retryAfter : 15) * 1000;
        }
      }

      if (attempts >= 60) { // Vérification WhatsApp pendant cinq minutes.
        active = false;
        if (paymentCompleted) {
          setWhatsappStatus((current) => ['sent', 'not_configured'].includes(current) ? current : 'failed');
        } else {
          setError("Le serveur n’a pas pu confirmer le paiement à temps. Ne relancez pas le paiement ; actualisez cette page ou contactez le support.");
        }
        setPaymentLoading(false);
        return;
      }
      if (active) timeoutId = setTimeout(checkStatus, retryDelay);
    };
    timeoutId = setTimeout(checkStatus, initialDelay);
    return () => {
      active = false;
      clearTimeout(timeoutId);
    };
  }, []);

  useEffect(() => {
    const referenceToCheck = paymentReference || activePaymentReference;
    if (!referenceToCheck) return undefined;
    setStep('PAYING');
    setPaymentLoading(true);
    return pollTransactionStatus(referenceToCheck, paymentStatusRetryDelay);
  }, [paymentReference, activePaymentReference, paymentStatusRetryDelay, pollTransactionStatus]);

  const handleCopyCredentials = () => {
    if (credentials?.username && credentials?.password) {
      navigator.clipboard.writeText(`Utilisateur : ${credentials.username}\nMot de passe : ${credentials.password}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-4">
        <Loader2 className="w-10 h-10 text-blue-500 animate-spin mb-3" />
        <p className="text-xs text-slate-400">Chargement de votre zone WiFi...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-4 max-w-md mx-auto">
      
      {/* EN-TÊTE DU PORTAIL */}
      <header className="text-center space-y-2 pt-4">
        <div className="inline-flex p-3 bg-blue-600 rounded-2xl text-white shadow-xl shadow-blue-600/30">
          <Wifi className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-black tracking-tight text-white">
          {portalData?.zone?.name || 'WiFi High-Speed'}
        </h1>
        <p className="text-xs text-slate-400 flex items-center justify-center gap-1">
          <ShieldCheck className="w-4 h-4 text-emerald-400" /> Connexion Internet Sécurisée & Rapide
        </p>
      </header>

      {/* MESSAGE D'ERREUR */}
      {error && (
        <div className="my-3 bg-red-500/10 border border-red-500/30 text-red-400 p-3 rounded-2xl text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ÉTAPE 1 : SELECTION DU FORFAIT ET PAIEMENT */}
      {step === 'SELECT_PLAN' && (
        <main className="space-y-5 my-4">
          
          {/* Liste des Forfaits */}
          <div className="space-y-2.5">
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block px-1">
              1. Choisissez votre forfait
            </label>
            <div className="grid grid-cols-1 gap-2.5">
              {visiblePlans.map((plan) => {
                const selectedPlanId = selectedPlan?._id ?? selectedPlan?.id;
                const planId = plan._id ?? plan.id;
                const isSelected = selectedPlanId != null && selectedPlanId === planId;
                return (
                  <div
                    key={plan._id || plan.id}
                    onClick={() => setSelectedPlan(plan)}
                    className={`p-4 rounded-2xl border transition cursor-pointer flex items-center justify-between ${
                      isSelected
                        ? 'bg-blue-600/20 border-blue-500 ring-2 ring-blue-500/30 text-white shadow-lg shadow-blue-500/20'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="font-bold text-sm flex items-center gap-2">
                        <span>{plan.name}</span>
                        {plan.badge && (
                          <span className="text-[10px] bg-blue-500/20 text-blue-300 px-2 py-0.5 rounded-full font-mono">
                            {plan.badge}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 flex items-center gap-3">
                        <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {plan.duration}</span>
                        <span className="flex items-center gap-1"><Zap className="w-3.5 h-3.5" /> {plan.speed || 'Haut Débit'}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-base font-extrabold text-emerald-400">{Math.round(Number(plan.price) * 1.005).toLocaleString('fr-FR')} FCFA</div>
                      <div className={`w-5 h-5 rounded-full border flex items-center justify-center ml-auto mt-1 ${
                        isSelected ? 'border-blue-500 bg-blue-500' : 'border-slate-700'
                      }`}>
                        {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            {planPageCount > 1 && (
              <div className="flex items-center justify-between gap-3 pt-1">
                <button type="button" onClick={() => setPlanPage((page) => Math.max(0, page - 1))} disabled={planPage === 0} className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 disabled:opacity-40">Précédent</button>
                <span className="text-xs text-slate-400">Page {planPage + 1} sur {planPageCount}</span>
                <button type="button" onClick={() => setPlanPage((page) => Math.min(planPageCount - 1, page + 1))} disabled={planPage >= planPageCount - 1} className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 disabled:opacity-40">Suivant</button>
              </div>
            )}
          </div>

          {/* Formulaire de Paiement Mobile Money */}
          <form onSubmit={handlePayment} className="space-y-3 bg-slate-900 border border-slate-800 p-4 rounded-2xl">
            <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block">
              2. Vos informations et le paiement
            </label>
            <p className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs leading-5 text-amber-200">Le montant affiché inclut une majoration de 0,5 %.</p>

            <label htmlFor="customer-first-name" className="block text-xs font-semibold text-slate-300">Prénom</label>
            <input id="customer-first-name" type="text" required value={customerFirstName} onChange={(e) => setCustomerFirstName(e.target.value)} className="w-full px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-sm text-white" />
            <label htmlFor="customer-last-name" className="block text-xs font-semibold text-slate-300">Nom</label>
            <input id="customer-last-name" type="text" required value={customerLastName} onChange={(e) => setCustomerLastName(e.target.value)} className="w-full px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-sm text-white" />
            <label htmlFor="customer-email" className="block text-xs font-semibold text-slate-300">Adresse e-mail</label>
            <input id="customer-email" type="email" required value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} className="w-full px-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-sm text-white" />

            <label htmlFor="customer-phone" className="block text-xs font-semibold text-slate-300">Numéro Mobile Money</label>
            <div className="relative">
              <Smartphone className="w-5 h-5 text-slate-500 absolute left-3 top-2.5" />
              <input
                id="customer-phone"
                type="tel"
                required
                placeholder="+237 670 000 000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-blue-500 font-mono"
              />
            </div>
            <label htmlFor="payment-network" className="block text-xs font-semibold text-slate-300">Réseau Mobile Money</label>
            <select id="payment-network" required value={network} onChange={(event) => setNetwork(event.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-sm text-white">
              <option value="mtn_cm">MTN MoMo</option>
              <option value="orange_cm">Orange Money</option>
            </select>
            <p className="text-[11px] leading-5 text-slate-400">
              Ce numéro sera utilisé pour confirmer le paiement Mobile Money.
            </p>
            <label htmlFor="whatsapp-phone" className="block text-xs font-semibold text-slate-300">Numéro WhatsApp pour recevoir vos identifiants</label>
            <div className="relative">
              <Smartphone className="w-5 h-5 text-slate-500 absolute left-3 top-2.5" />
              <input
                id="whatsapp-phone"
                type="tel"
                required
                placeholder="+237 670 000 000"
                value={whatsappPhone}
                onChange={(event) => setWhatsappPhone(event.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-800 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-blue-500 font-mono"
              />
            </div>
            <label className="flex items-start gap-2 text-xs leading-5 text-slate-300">
              <input
                type="checkbox"
                required
                checked={whatsappConsent}
                onChange={(event) => setWhatsappConsent(event.target.checked)}
                className="mt-1 accent-blue-500"
              />
              <span>J’accepte de recevoir mes identifiants de connexion par WhatsApp au numéro indiqué ci-dessus.</span>
            </label>

            <button
              type="submit"
              disabled={paymentLoading || !phone || !whatsappPhone || !whatsappConsent}
              className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition shadow-lg shadow-blue-600/30"
            >
              {paymentLoading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <>Payer {totalToPay ? `${totalToPay.toLocaleString('fr-FR')} FCFA` : ''}</>
              )}
            </button>
          </form>

        </main>
      )}

      {/* ÉTAPE 2 : ATTENTE DU PAIEMENT EN COURS */}
      {step === 'PAYING' && (
        <main className="my-auto text-center space-y-4 py-8 bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div className="relative inline-flex">
            <div className="w-16 h-16 bg-blue-600/20 border border-blue-500/30 rounded-full flex items-center justify-center text-blue-400 animate-pulse">
              <Smartphone className="w-8 h-8" />
            </div>
          </div>
          <div className="space-y-1">
            <h3 className="font-bold text-white text-base">Validation sur votre téléphone</h3>
            <p className="text-xs text-slate-400">
              Tapez votre code secret Mobile Money sur la notification envoyée au <span className="font-mono text-white">{phone}</span>.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 p-3 rounded-xl">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>En attente de confirmation...</span>
          </div>
        </main>
      )}

      {/* ÉTAPE 3 : ÉCRAN DE VALIDATION ET IDENTIFIANTS */}
      {step === 'SUCCESS' && (
        <main className="my-auto space-y-4 py-4">
          <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
            
            <div className="w-12 h-12 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h3 className="font-extrabold text-white text-lg">Validation réussie !</h3>
              <p className="text-xs text-slate-400">Voici vos identifiants personnels pour vous connecter au WiFi</p>
            </div>

            <div className={`rounded-xl border p-3 text-left text-xs leading-5 ${
              whatsappStatus === 'sent'
                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/20 bg-amber-500/10 text-amber-200'
            }`}>
              {whatsappStatus === 'sent'
                ? `WhatsApp a accepté l’envoi des identifiants au ${ticketDeliveryPhone}.`
                : whatsappStatus === 'sending' || whatsappStatus === 'pending'
                  ? `Envoi du message WhatsApp au ${ticketDeliveryPhone} en cours.`
                  : 'L’envoi WhatsApp n’a pas été confirmé. Vos identifiants restent disponibles ci-dessous.'}
            </div>

            {/* Identifiants affichés après validation du paiement */}
            <div className="bg-slate-950 border border-slate-800 p-4 rounded-xl space-y-4 text-left">
              <div>
                <div className="text-[11px] text-slate-500 uppercase font-semibold">Nom d'utilisateur</div>
                <div className="text-xl font-black font-mono text-emerald-400 tracking-wider select-all">
                  {credentials?.username}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 uppercase font-semibold">Mot de passe</div>
                <div className="text-xl font-black font-mono text-emerald-400 tracking-wider select-all">
                  {credentials?.password}
                </div>
              </div>
            </div>

            <button
              onClick={handleCopyCredentials}
              className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 rounded-lg transition"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Identifiants copiés !' : 'Copier les identifiants'}
            </button>

            {/* The router login destination is accepted only over HTTPS and from an explicit host allowlist. */}
            {linkLogin ? <form action={linkLogin} method="post" className="pt-2">
              <input type="hidden" name="username" value={credentials?.username || ''} />
              <input type="hidden" name="password" value={credentials?.password || ''} />
              <input type="hidden" name="dst" value="https://google.com" />
              
              <button
                type="submit"
                className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm rounded-xl flex items-center justify-center gap-2 transition shadow-lg shadow-emerald-600/30"
              >
                <Wifi className="w-5 h-5" /> Se Connecter à Internet
              </button>
            </form> : <p className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-xs leading-5 text-amber-200">
              La connexion automatique est désactivée pour ce routeur. Copiez vos identifiants et connectez-vous depuis la page HTTPS du Hotspot.
            </p>}

          </div>
        </main>
      )}

      {/* PIED DE PAGE PORTAIL */}
      <footer className="text-center py-2 text-[11px] text-slate-500 border-t border-slate-900">
        Propulsé par <span className="font-semibold text-slate-400">Sanda WiFi SaaS</span>
      </footer>

    </div>
  );
}
