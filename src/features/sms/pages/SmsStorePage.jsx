import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { smsService } from '../../../services/smsService';
import { 
  MessageSquare, 
  Zap, 
  CheckCircle2, 
  Smartphone, 
  Loader2, 
  ShieldCheck,
  AlertCircle,
  Clock
} from 'lucide-react';

export default function SmsStorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const paymentReference = searchParams.get('reference');
  const [balance, setBalance] = useState(0);
  const [packs, setPacks] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // État d'achat
  const [selectedPack, setSelectedPack] = useState(null);
  const [phone, setPhone] = useState('');
  const [network, setNetwork] = useState('mtn_cm');
  const [statusRetryDelay, setStatusRetryDelay] = useState(0);
  const [purchasing, setPurchasing] = useState(false);
  const [message, setMessage] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      const data = await smsService.getSmsStoreInfo();
      const normalizedPacks = (data.packs || [
        { id: 'MINI', pack_key: 'MINI', smsCount: 100, price: 2000, label: 'MINI' },
        { id: 'STARTER', pack_key: 'STARTER', smsCount: 500, price: 6000, label: 'STARTER', popular: true },
        { id: 'PRO', pack_key: 'PRO', smsCount: 2000, price: 20000, label: 'PRO' },
      ]).map((pack) => ({
        ...pack,
        id: pack.id || pack.pack_key || pack.key || pack.name,
        pack_key: pack.pack_key || pack.id || pack.key || pack.name,
        smsCount: pack.smsCount ?? pack.sms_count ?? pack.count ?? 0,
        label: pack.label || pack.name || pack.pack_key || pack.id,
      }));

      setBalance(data.balance || data.sms_balance || 0);
      setPacks(normalizedPacks);
      if (normalizedPacks.length > 0) {
        setSelectedPack(normalizedPacks[1] || normalizedPacks[0]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (!paymentReference) return undefined;

    let active = true;
    let timeoutId;
    let attempts = 0;
    const checkPayment = async () => {
      if (!active) return;
      attempts += 1;
      let retryDelay = 5000;

      try {
        const result = await smsService.getSmsPurchaseStatus(paymentReference);
        if (!active) return;
        if (result.payment_url) {
          const checkoutUrl = new URL(result.payment_url);
          if (checkoutUrl.protocol === 'https:') window.location.assign(checkoutUrl.href);
          return;
        }

        if (result.status === 'complete') {
          setMessage({
            type: 'success',
            text: `Paiement confirmé ! ${Number(result.sms_count).toLocaleString('fr-FR')} SMS ont été ajoutés à votre stock.`,
          });
          await fetchData();
          return;
        }
        if (result.status === 'failed') {
          setMessage({ type: 'error', text: result.message || 'Le paiement a été refusé ou annulé.' });
          return;
        }
        setMessage({
          type: 'pending',
          text: attempts >= 60
            ? 'Paiement toujours en attente. Actualisez cette page pour vérifier à nouveau.'
            : 'Paiement en cours de confirmation. Ne relancez pas l’achat.',
        });
      } catch (err) {
        if (!active) return;
        console.error('Échec de vérification du paiement SMS:', err);
        setMessage({
          type: 'pending',
          text: 'Impossible de vérifier le paiement pour le moment. La vérification va réessayer automatiquement.',
        });
        if (err.response?.status === 429) {
          const retryAfter = Number(err.response.headers?.['retry-after'] || 15);
          retryDelay = Math.max(15, Number.isFinite(retryAfter) ? retryAfter : 15) * 1000;
        }
      }

      if (active && attempts < 60) {
        timeoutId = setTimeout(checkPayment, retryDelay);
      }
    };

    timeoutId = setTimeout(checkPayment, statusRetryDelay);
    return () => {
      active = false;
      clearTimeout(timeoutId);
    };
  }, [paymentReference, fetchData, statusRetryDelay]);

  const handleBuy = async (e) => {
    e.preventDefault();
    if (!selectedPack || !phone) return;

    setPurchasing(true);
    setMessage(null);

    try {
      const result = await smsService.buySmsPack({
        packId: selectedPack.id || selectedPack._id,
        phone,
        network
      });
      if (result.payment_url) {
        const checkoutUrl = new URL(result.payment_url);
        if (checkoutUrl.protocol !== 'https:') {
          throw new Error('Adresse de paiement SasPay invalide.');
        }
        window.location.assign(checkoutUrl.href);
      } else if (result.reference) {
        setSearchParams({ reference: result.reference });
      }
    } catch (err) {
      const recoveryReference = err.response?.data?.reference;
      if (recoveryReference) {
        const retryAfter = Number(err.response.headers?.['retry-after'] || 0);
        setStatusRetryDelay(Math.max(0, retryAfter * 1000));
        setMessage({ type: 'pending', text: 'Paiement en cours de vérification. Ne relancez pas l’achat.' });
        setSearchParams({ reference: recoveryReference });
      } else {
        setMessage({
          type: 'error',
          text: err.response?.data?.error || err.message || 'Erreur lors de l\'achat du pack SMS.',
        });
      }
    } finally {
      setPurchasing(false);
    }
  };

  if (loading) {
    return (
      <div className="h-64 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-6 rounded-2xl">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-purple-400" /> Boutique SMS
          </h1>
          <p className="text-xs text-slate-400">Rechargez votre solde pour envoyer des notifications SMS à vos clients</p>
        </div>
        
        <div className="bg-purple-500/10 border border-purple-500/20 px-4 py-3 rounded-xl flex items-center gap-3 shrink-0">
          <Zap className="w-5 h-5 text-purple-400" />
          <div>
            <div className="text-[11px] text-slate-400 font-medium uppercase">Solde SMS Actuel</div>
            <div className="text-xl font-extrabold text-white">{balance.toLocaleString('fr-FR')} SMS</div>
          </div>
        </div>
      </div>

      {message && (
        <div className={`p-4 rounded-2xl text-xs flex items-center gap-2 ${
          message.type === 'success'
            ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400'
            : message.type === 'pending'
              ? 'bg-amber-500/10 border border-amber-500/20 text-amber-300'
              : 'bg-red-500/10 border border-red-500/20 text-red-400'
        }`}>
          {message.type === 'success'
            ? <CheckCircle2 className="w-4 h-4 shrink-0" />
            : message.type === 'pending'
              ? <Clock className="w-4 h-4 shrink-0" />
              : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{message.text}</span>
        </div>
      )}

      {/* Grille des Packs SMS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {packs.map((pack) => {
          const selectedPackId = selectedPack?._id ?? selectedPack?.id;
          const packId = pack._id ?? pack.id;
          const isSelected = selectedPackId != null && selectedPackId === packId;
          return (
            <div
              key={pack.id || pack._id}
              onClick={() => setSelectedPack(pack)}
              className={`p-6 rounded-2xl border transition cursor-pointer flex flex-col justify-between space-y-4 relative ${
                isSelected
                  ? 'bg-purple-600/20 border-purple-500 ring-2 ring-purple-500/30 shadow-xl shadow-purple-500/20'
                  : 'bg-slate-900 border-slate-800 hover:border-slate-700'
              }`}
            >
              {pack.popular && (
                <span className="absolute -top-3 right-4 bg-purple-600 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-md">
                  Recommandé
                </span>
              )}

              <div className="space-y-2">
                <span className="text-xs font-semibold text-purple-400 uppercase tracking-wider">{pack.label}</span>
                <div className="text-3xl font-black text-white">{pack.smsCount} <span className="text-sm font-normal text-slate-400">SMS</span></div>
                <p className="text-xs text-slate-400">Envoi immédiat via nos routes SMS locales garanties</p>
              </div>

              <div className="pt-4 border-t border-slate-800/80 flex items-center justify-between">
                <div className="text-lg font-bold text-emerald-400">{pack.price.toLocaleString('fr-FR')} FCFA</div>
                <div className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                  isSelected ? 'border-purple-500 bg-purple-500' : 'border-slate-700'
                }`}>
                  {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Formulaire de Rechargement */}
      <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl space-y-4">
        <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" /> Payer le Pack Sélectionné ({selectedPack?.smsCount || 0} SMS)
        </h3>

        <form onSubmit={handleBuy} className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Numéro Débité</label>
            <div className="relative">
              <Smartphone className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
              <input
                type="tel"
                required
                placeholder="6XXXXXXXX"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-purple-500 font-mono"
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-500">Choisissez le même réseau que celui du numéro ci-dessus.</p>
          </div>

          <div>
            <label htmlFor="sms-payment-network" className="block text-xs font-medium text-slate-400 mb-1">Réseau</label>
            <select id="sms-payment-network" required value={network} onChange={(event) => setNetwork(event.target.value)} className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white">
              <option value="mtn_cm">MTN MoMo</option>
              <option value="orange_cm">Orange Money</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={purchasing || !phone}
            className="w-full py-2.5 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 transition shadow-lg shadow-purple-600/20"
          >
            {purchasing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <>Payer {selectedPack ? `${selectedPack.price.toLocaleString('fr-FR')} FCFA` : ''}</>
            )}
          </button>
        </form>
      </div>

    </div>
  );
}
