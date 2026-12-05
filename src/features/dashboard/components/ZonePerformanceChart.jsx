import { useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Loader2 } from 'lucide-react';
import { dashboardService } from '../../../services/dashboardService';

const formatMoney = (value) => `${Number(value || 0).toLocaleString('fr-FR')} FCFA`;
const formatTickets = (value) => `${Number(value || 0).toLocaleString('fr-FR')} tickets`;

export default function ZonePerformanceChart({ zones = [] }) {
  const [view, setView] = useState('all');
  const [selectedZoneId, setSelectedZoneId] = useState('');
  const [reportData, setReportData] = useState([]);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState('');
  const reportRequestId = useRef(0);

  const defaultZoneId = zones.length ? String(zones[0].id) : '';
  const activeZoneId = zones.some((zone) => String(zone.id) === selectedZoneId)
    ? selectedZoneId
    : defaultZoneId;
  const selectedZone = zones.find((zone) => String(zone.id) === activeZoneId);

  const loadReport = async (nextView, zoneId = activeZoneId) => {
    const requestId = ++reportRequestId.current;
    setReportLoading(true);
    setReportError('');

    try {
      const data = nextView === 'top'
        ? await dashboardService.getTopPlans(zoneId)
        : await dashboardService.getSalesByZone(nextView);
      if (requestId === reportRequestId.current) {
        setReportData(nextView === 'top' ? data.topPlans : data.salesByZone);
      }
    } catch {
      if (requestId === reportRequestId.current) {
        setReportData([]);
        setReportError('Impossible de charger ces statistiques de ventes.');
      }
    } finally {
      if (requestId === reportRequestId.current) setReportLoading(false);
    }
  };

  const handleViewChange = (event) => {
    const nextView = event.target.value;
    setView(nextView);
    if (nextView === 'all') {
      reportRequestId.current += 1;
      setReportLoading(false);
      setReportError('');
      return;
    }
    if (nextView === 'top' && !activeZoneId) {
      reportRequestId.current += 1;
      setReportLoading(false);
      setReportError('');
      return;
    }
    loadReport(nextView);
  };

  const handleZoneChange = (event) => {
    const zoneId = event.target.value;
    setSelectedZoneId(zoneId);
    if (view === 'top') loadReport('top', zoneId);
  };

  const chartData = view === 'all' ? zones : reportData;
  const hasSales = chartData.some((item) => Number(item.ticketsSold) > 0 || Number(item.revenue) > 0);
  const title = view === 'all'
    ? 'Rentabilité et ventes par zone'
    : view === 'top'
      ? 'Forfaits les plus vendus'
      : 'Tickets vendus par zone';
  const description = view === 'all'
    ? 'Revenus nets crédités et tickets vendus depuis la création de vos zones.'
    : view === 'month'
      ? 'Total des tickets vendus par zone pendant le mois civil en cours.'
      : view === 'week'
        ? 'Total des tickets vendus par zone depuis le lundi de cette semaine.'
        : `Top 10 des forfaits vendus dans ${selectedZone?.zoneName || 'la zone sélectionnée'}, toutes périodes confondues.`;

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">{title}</h2>
          <p className="mt-1 text-xs text-slate-400">{description}</p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="flex flex-col gap-1 text-[11px] text-slate-400">
            Vue
            <select
              value={view}
              onChange={handleViewChange}
              className="min-w-48 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white"
            >
              <option value="all">Historique complet</option>
              <option value="month">Mois en cours</option>
              <option value="week">Semaine en cours</option>
              <option value="top">Forfaits les plus vendus</option>
            </select>
          </label>
          {view === 'top' && (
            <label className="flex flex-col gap-1 text-[11px] text-slate-400">
              Zone WiFi
              <select
                value={activeZoneId}
                onChange={handleZoneChange}
                disabled={!zones.length}
                className="min-w-48 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white disabled:opacity-50"
              >
                {zones.map((zone) => (
                  <option key={zone.id} value={String(zone.id)}>{zone.zoneName}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>

      {!zones.length ? (
        <div className="flex h-64 items-center justify-center text-center text-sm text-slate-500">
          Aucune zone WiFi n’est encore créée.
        </div>
      ) : reportLoading ? (
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-7 w-7 animate-spin text-blue-500" />
        </div>
      ) : reportError ? (
        <div className="flex h-64 items-center justify-center text-center text-sm text-red-400">
          {reportError}
        </div>
      ) : !hasSales ? (
        <div className="flex h-64 items-center justify-center text-center text-sm text-slate-500">
          {view === 'top'
            ? 'Aucun forfait vendu dans cette zone.'
            : view === 'all'
              ? 'Les ventes apparaîtront ici après la première vente de ticket.'
              : 'Aucune vente de ticket pour cette période.'}
        </div>
      ) : (
        <div
          className="h-72 w-full"
          role="img"
          aria-label={view === 'all' ? 'Graphique des revenus nets et tickets vendus par zone' : title}
        >
          <ResponsiveContainer width="100%" height="100%">
            {view === 'all' ? (
              <ComposedChart data={chartData} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                <CartesianGrid stroke="#29312c" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="zoneName"
                  tick={{ fill: '#9ca3af', fontSize: 11 }}
                  axisLine={{ stroke: '#374151' }}
                  tickLine={false}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={52}
                />
                <YAxis
                  yAxisId="revenue"
                  tick={{ fill: '#9ca3af', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value) => Number(value).toLocaleString('fr-FR')}
                  width={72}
                />
                <YAxis
                  yAxisId="tickets"
                  orientation="right"
                  allowDecimals={false}
                  tick={{ fill: '#9ca3af', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={38}
                />
                <Tooltip
                  contentStyle={{ background: '#111713', border: '1px solid #374151', borderRadius: 12 }}
                  labelStyle={{ color: '#f3f4f6', marginBottom: 4 }}
                  formatter={(value, name) => [
                    name === 'Revenu net' ? formatMoney(value) : formatTickets(value),
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ color: '#cbd5e1', fontSize: 12 }} />
                <Bar
                  yAxisId="revenue"
                  dataKey="revenue"
                  name="Revenu net"
                  fill="#4ade80"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={48}
                />
                <Line
                  yAxisId="tickets"
                  type="monotone"
                  dataKey="ticketsSold"
                  name="Tickets vendus"
                  stroke="#a3a3a3"
                  strokeWidth={2}
                  dot={{ fill: '#a3a3a3', r: 3 }}
                  activeDot={{ r: 5 }}
                />
              </ComposedChart>
            ) : (
              <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                <CartesianGrid stroke="#29312c" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey={view === 'top' ? 'planName' : 'zoneName'}
                  tick={{ fill: '#9ca3af', fontSize: 11 }}
                  axisLine={{ stroke: '#374151' }}
                  tickLine={false}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={64}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#9ca3af', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip
                  contentStyle={{ background: '#111713', border: '1px solid #374151', borderRadius: 12 }}
                  labelStyle={{ color: '#f3f4f6', marginBottom: 4 }}
                  formatter={(value) => [formatTickets(value), 'Tickets vendus']}
                />
                <Bar
                  dataKey="ticketsSold"
                  name="Tickets vendus"
                  fill="#60a5fa"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={48}
                />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
