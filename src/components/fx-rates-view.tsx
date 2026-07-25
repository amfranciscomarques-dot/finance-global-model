'use client';

import { useState, useEffect, useCallback } from 'react';
import { DollarSign, Plus, RefreshCw, Loader2, TrendingUp, TrendingDown, AlertTriangle, Bell } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { LineChart, Line, ResponsiveContainer, YAxis } from 'recharts';
import { getExchangeRates, createExchangeRate, fetchExchangeRates } from '@/lib/api';
import { ExchangeRateInfo } from '@/lib/types';
import { demoFxRates } from '@/lib/demo-data';
import { DataLoadError } from '@/components/data-load-error';
import { useToast } from '@/hooks/use-toast';
import { motion } from 'framer-motion';
import { useTranslations } from 'next-intl';

const currencyFlags: Record<string, string> = {
  EUR: '🇪🇺', GBP: '🇬🇧', USD: '🇺🇸', CHF: '🇨🇭', JPY: '🇯🇵',
  SEK: '🇸🇪', NOK: '🇳🇴', DKK: '🇩🇰', PLN: '🇵🇱', CZK: '🇨🇿',
};

const currencySymbols: Record<string, string> = {
  EUR: '€', GBP: '£', USD: '$', CHF: 'Fr', JPY: '¥',
  SEK: 'kr', NOK: 'kr', DKK: 'kr', PLN: 'zł', CZK: 'Kč',
};

const rateChanges: Record<string, { change: string; positive: boolean; dailyChange: string; bid: string; ask: string }> = {
  GBP: { change: '-1.9%', positive: false, dailyChange: '-0.12%', bid: '0.8559', ask: '0.8583' },
  USD: { change: '+2.0%', positive: true, dailyChange: '+0.08%', bid: '1.0812', ask: '1.0828' },
  CHF: { change: '-0.5%', positive: false, dailyChange: '-0.03%', bid: '0.9408', ask: '0.9422' },
};

// 12-month trend data for major currency pairs
const trendData: Record<string, number[]> = {
  GBP: [0.8740, 0.8720, 0.8690, 0.8650, 0.8620, 0.8600, 0.8590, 0.8585, 0.8580, 0.8575, 0.8573, 0.8571],
  USD: [1.1040, 1.0980, 1.0950, 1.0920, 1.0900, 1.0880, 1.0870, 1.0860, 1.0850, 1.0840, 1.0830, 1.0820],
  CHF: [0.9450, 0.9440, 0.9435, 0.9430, 0.9425, 0.9420, 0.9418, 0.9416, 0.9414, 0.9412, 0.9413, 0.9415],
};

// Rate alert thresholds
function isRateAlert(currency: string): boolean {
  const changes: Record<string, number> = { GBP: -1.9, USD: 2.0, CHF: -0.5 };
  return Math.abs(changes[currency] || 0) > 2;
}

function MiniLineChart({ data, color }: { data: number[]; color: string }) {
  const chartData = data.map((v, i) => ({ x: i, value: v }));
  return (
    <div className="w-24 h-10">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 1, right: 1, left: 1, bottom: 1 }}>
          <YAxis domain={['dataMin', 'dataMax']} hide />
          <Line type="monotone" dataKey="value" stroke={color} strokeWidth={1.5} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function FxRatesView() {
  const t = useTranslations('fxRates');
  const [activeTab, setActiveTab] = useState('closing');
  const [rates, setRates] = useState<ExchangeRateInfo[]>(demoFxRates);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [alertDialogOpen, setAlertDialogOpen] = useState(false);
  const [newRate, setNewRate] = useState<Partial<ExchangeRateInfo>>({
    currency: '', rateType: 'closing', rate: 0, source: 'Manual', rateDate: '2024-12-31',
  });
  const { toast } = useToast();

  const loadRates = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const data = await getExchangeRates(undefined, activeTab);
      if (data && data.length > 0) {
        setRates(data);
      }
    } catch (err) {
      console.error('Failed to load FX rates', err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  const handleFetchRates = async () => {
    setFetching(true);
    try {
      const today = new Date();
      const to = today.toISOString().slice(0, 10);
      const from = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10);
      const result = await fetchExchangeRates(from, to, ['USD', 'GBP', 'CHF']);
      toast({
        title: 'FX rates imported',
        description: `Imported ${result.importedDaily} daily rates and ${result.importedAverages} monthly averages from Frankfurter.`,
      });
      await loadRates();
    } catch (err) {
      toast({
        title: 'Import failed',
        description: err instanceof Error ? err.message : 'Could not fetch FX rates',
        variant: 'destructive',
      });
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    loadRates();
  }, [loadRates]);

  const handleAddRate = async () => {
    if (!newRate.currency || !newRate.rate) return;
    setSaving(true);
    try {
      const created = await createExchangeRate(newRate);
      setRates([...rates, created]);
      setDialogOpen(false);
      setNewRate({ currency: '', rateType: 'closing', rate: 0, source: 'Manual', rateDate: '2024-12-31' });
      toast({ title: t('toast.addedTitle'), description: t('toast.addedDesc', { currency: newRate.currency ?? '' }) });
    } catch (err) {
      toast({ title: t('toast.errorTitle'), description: err instanceof Error ? err.message : t('toast.addError'), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  // Get summary rates for the cards
  const gbpRate = rates.find(r => r.currency === 'GBP' && r.rateType === 'closing');
  const usdRate = rates.find(r => r.currency === 'USD' && r.rateType === 'closing');
  const chfRate = rates.find(r => r.currency === 'CHF' && r.rateType === 'closing');

  return (
    <div className="space-y-6">
      {loadError && <DataLoadError />}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-emerald-600" />
            {t('title')}
          </h2>
          <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="bg-emerald-600 hover:bg-emerald-700 transition-colors">
                <Plus className="w-4 h-4 mr-1" /> {t('addRate')}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t('addRateTitle')}</DialogTitle>
                <DialogDescription>{t('addRateDesc')}</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('currency')}</Label>
                    <Select value={newRate.currency || ''} onValueChange={(v) => setNewRate({ ...newRate, currency: v })}>
                      <SelectTrigger><SelectValue placeholder={t('select')} /></SelectTrigger>
                      <SelectContent>
                        {['EUR','GBP','USD','CHF','JPY','SEK','NOK','DKK','PLN','CZK'].map(c => (
                          <SelectItem key={c} value={c}>{c}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>{t('rateType')}</Label>
                    <Select value={newRate.rateType || 'closing'} onValueChange={(v) => setNewRate({ ...newRate, rateType: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="closing">{t('closing')}</SelectItem>
                        <SelectItem value="average">{t('average')}</SelectItem>
                        <SelectItem value="historical">{t('historical')}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>{t('rateInput')}</Label>
                  <Input type="number" step="0.0001" placeholder="e.g. 0.8571" value={newRate.rate || ''}
                    onChange={(e) => setNewRate({ ...newRate, rate: parseFloat(e.target.value) })} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t('rateDate')}</Label>
                    <Input type="date" value={newRate.rateDate || '2024-12-31'}
                      onChange={(e) => setNewRate({ ...newRate, rateDate: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>{t('source')}</Label>
                    <Select value={newRate.source || 'Manual'} onValueChange={(v) => setNewRate({ ...newRate, source: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ECB">ECB</SelectItem>
                        <SelectItem value="Manual">Manual</SelectItem>
                        <SelectItem value="Bloomberg">Bloomberg</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDialogOpen(false)}>{t('cancel')}</Button>
                <Button className="bg-emerald-600 hover:bg-emerald-700 active:scale-95 transition-all" onClick={handleAddRate} disabled={saving}>
                  {saving ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : null} {t('addRate')}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Button variant="outline" className="gap-1" onClick={() => setAlertDialogOpen(true)}>
            <Bell className="w-4 h-4" /> {t('rateAlert')}
          </Button>
          <Button variant="outline" onClick={handleFetchRates} disabled={fetching} className="transition-all active:scale-95">
            {fetching ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-1" />}
            Import ECB rates
          </Button>
          <Button variant="outline" onClick={loadRates} className="transition-all active:scale-95">
            <RefreshCw className="w-4 h-4 mr-1" /> {t('refresh')}
          </Button>
        </div>
      </div>

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
        <Card className="shadow-sm border border-slate-200/60 dark:border-slate-700/40">
          <CardContent className="p-0">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <div className="px-6 pt-6">
                <TabsList>
                  <TabsTrigger value="closing">{t('tabs.closing')}</TabsTrigger>
                  <TabsTrigger value="average">{t('tabs.average')}</TabsTrigger>
                  <TabsTrigger value="historical">{t('tabs.historical')}</TabsTrigger>
                </TabsList>
              </div>

              {['closing', 'average', 'historical'].map((tab) => (
                <TabsContent key={tab} value={tab} className="mt-0">
                  {loading ? (
                    <div className="flex items-center justify-center py-12">
                      <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                      <span className="ml-2 text-sm text-muted-foreground">{t('loading')}</span>
                    </div>
                  ) : (
                    <div className="max-h-[500px] overflow-y-auto">
                      <Table className="premium-table">
                        <TableHeader>
                          <TableRow className="cursor-pointer transition-colors duration-150 sticky top-0 bg-white dark:bg-slate-900 z-10 border-b-2 border-slate-200 dark:border-slate-700">
                            <TableHead>{t('headers.currency')}</TableHead>
                            <TableHead>{t('headers.rateDate')}</TableHead>
                            <TableHead className="text-right">{t('headers.rate')}</TableHead>
                            <TableHead>{t('headers.source')}</TableHead>
                            <TableHead className="text-right">{t('headers.inverse')}</TableHead>
                            <TableHead className="hidden sm:table-cell text-center">{t('headers.trend')}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {rates.filter((r) => r.rateType === tab).map((rate, index) => {
                            const trend = trendData[rate.currency];
                            const hasAlert = isRateAlert(rate.currency);
                            return (
                              <TableRow key={rate.id} className={`cursor-pointer transition-colors duration-150 hover:bg-emerald-50/50 dark:hover:bg-emerald-900/10 ${index % 2 === 1 ? 'bg-slate-50/50 dark:bg-slate-800/20' : ''}`}>
                                <TableCell>
                                  <span className="flex items-center gap-2">
                                    <span className="text-lg">{currencyFlags[rate.currency] || '💱'}</span>
                                    <span className="font-medium">{rate.currency}</span>
                                    <span className="text-[10px] text-muted-foreground font-mono">({currencySymbols[rate.currency] || rate.currency})</span>
                                    {hasAlert && (
                                      <span title={t('alertTooltip')}>
                                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                                      </span>
                                    )}
                                  </span>
                                </TableCell>
                                <TableCell className="text-muted-foreground">{typeof rate.rateDate === 'string' && rate.rateDate.includes('T') ? rate.rateDate.split('T')[0] : rate.rateDate}</TableCell>
                                <TableCell className="text-right font-mono font-semibold">{rate.rate.toFixed(4)}</TableCell>
                                <TableCell>
                                  <Badge variant="outline" className={rate.source === 'ECB' ? 'border-emerald-200 text-emerald-700 dark:border-emerald-800 dark:text-emerald-400' : rate.source === 'Manual' ? 'border-amber-200 text-amber-700 dark:border-amber-800 dark:text-amber-400' : 'border-slate-200'}>
                                    {rate.source}
                                  </Badge>
                                </TableCell>
                                <TableCell className="text-right font-mono text-muted-foreground">
                                  {rate.rate !== 0 ? (1 / rate.rate).toFixed(4) : '—'}
                                </TableCell>
                                <TableCell className="hidden sm:table-cell">
                                  <div className="flex justify-center">
                                    {trend ? (
                                      <MiniLineChart data={trend} color={rateChanges[rate.currency]?.positive ? '#10b981' : '#f59e0b'} />
                                    ) : (
                                      <span className="text-xs text-muted-foreground">—</span>
                                    )}
                                  </div>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </TabsContent>
              ))}
            </Tabs>
          </CardContent>
        </Card>
      </motion.div>

      {/* Enhanced Rate Cards with more detail */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'EUR/GBP', rate: gbpRate?.rate.toFixed(4) || '0.8571', currency: 'GBP' },
          { label: 'EUR/USD', rate: usdRate?.rate.toFixed(4) || '1.0820', currency: 'USD' },
          { label: 'EUR/CHF', rate: chfRate?.rate.toFixed(4) || '0.9415', currency: 'CHF' },
        ].map((item, index) => {
          const changeInfo = rateChanges[item.currency];
          const hasAlert = isRateAlert(item.currency);
          const trend = trendData[item.currency];
          return (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 + index * 0.1 }}
            >
              <Card className={`shadow-sm border border-slate-200/60 dark:border-slate-700/40 bg-gradient-to-br from-emerald-50/80 to-white dark:from-emerald-950/30 dark:to-slate-900 hover:scale-[1.02] transition-all duration-200 hover:shadow-emerald-500/10 hover:shadow-lg ${hasAlert ? 'ring-1 ring-amber-300 dark:ring-amber-700' : ''}`}>
                <CardContent className="p-4">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{item.label}</p>
                    <span className="text-lg">{currencyFlags[item.currency]}</span>
                  </div>
                  <p className="text-2xl font-bold font-mono">{item.rate}</p>
                  <div className="flex items-center justify-between mt-2">
                    <p className={`text-xs flex items-center gap-0.5 ${changeInfo?.positive ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                      {changeInfo?.positive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                      {changeInfo?.change} {t('vsOpening')}
                    </p>
                    {hasAlert && (
                      <Badge className="bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800 text-[9px] flex items-center gap-0.5">
                        <AlertTriangle className="w-2.5 h-2.5" /> {t('alert')}
                      </Badge>
                    )}
                  </div>
                  {/* Bid/Ask spread */}
                  {changeInfo && (
                    <div className="grid grid-cols-2 gap-2 mt-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div>
                        <p className="text-[9px] text-muted-foreground uppercase">{t('bid')}</p>
                        <p className="text-xs font-mono font-medium">{changeInfo.bid}</p>
                      </div>
                      <div>
                        <p className="text-[9px] text-muted-foreground uppercase">{t('ask')}</p>
                        <p className="text-xs font-mono font-medium">{changeInfo.ask}</p>
                      </div>
                    </div>
                  )}
                  {/* Mini trend chart */}
                  {trend && (
                    <div className="mt-2">
                      <MiniLineChart data={trend} color={changeInfo?.positive ? '#10b981' : '#f59e0b'} />
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>

      {/* Rate Alert Setup Dialog */}
      <Dialog open={alertDialogOpen} onOpenChange={setAlertDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Bell className="w-5 h-5 text-amber-500" />
              {t('alertSetup')}
            </DialogTitle>
            <DialogDescription>{t('alertSetupDesc')}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <Label>{t('currencyPair')}</Label>
              <Select defaultValue="GBP">
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="GBP">EUR/GBP</SelectItem>
                  <SelectItem value="USD">EUR/USD</SelectItem>
                  <SelectItem value="CHF">EUR/CHF</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t('threshold')}</Label>
                <Input type="number" step="0.1" defaultValue="2.0" />
              </div>
              <div className="space-y-2">
                <Label>{t('direction')}</Label>
                <Select defaultValue="both">
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="both">{t('dirBoth')}</SelectItem>
                    <SelectItem value="up">{t('dirUp')}</SelectItem>
                    <SelectItem value="down">{t('dirDown')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>{t('notificationMethod')}</Label>
              <Select defaultValue="email">
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="email">{t('email')}</SelectItem>
                  <SelectItem value="inapp">{t('inApp')}</SelectItem>
                  <SelectItem value="both">{t('both')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAlertDialogOpen(false)}>{t('cancel')}</Button>
            <Button className="bg-emerald-600 hover:bg-emerald-700 active:scale-95 transition-all" onClick={() => { setAlertDialogOpen(false); toast({ title: t('toast.alertCreatedTitle'), description: t('toast.alertCreatedDesc') }); }}>
              {t('createAlert')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
