export type Verdict = 'watch' | 'pass' | 'hold';
export type DealType = 'rehab_ma' | 'normal_ma' | 'mbo_lbo' | 'foreign_capital';

export interface ReportMeta {
  slug: string;
  company: string;
  exchange?: string;
  industry: string;
  date: string;
  verdict: Verdict;
  verdictLabel: string;
  summary: string;
  basis: string;
}

export const DEAL_TYPE_LABELS: Record<DealType, string> = {
  rehab_ma:       '재활 M&A',
  normal_ma:      '일반 M&A',
  mbo_lbo:        'MBO/LBO',
  foreign_capital:'외국자본 유치',
};

export const VERDICT_CONFIG: Record<Verdict, { label: string; color: string; bg: string }> = {
  watch: { label: '투자 유보', color: '#dc2626', bg: '#fee2e2' },
  hold:  { label: '추가 검토', color: '#d97706', bg: '#fef3c7' },
  pass:  { label: '투자 가능', color: '#16a34a', bg: '#dcfce7' },
};
