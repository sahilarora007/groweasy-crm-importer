'use client';

import React, { useState, useRef } from 'react';
import Papa from 'papaparse';

type CRMField = 'name' | 'email' | 'phone' | 'company' | 'notes' | 'owner' | 'skip';

const CRM_FIELDS: { value: CRMField; label: string; desc: string }[] = [
  { value: 'name', label: 'Name', desc: 'Full name or contact name' },
  { value: 'email', label: 'Email', desc: 'Email address for communication' },
  { value: 'phone', label: 'Phone', desc: 'Mobile, cell, or landline phone' },
  { value: 'company', label: 'Company', desc: 'Company or organization name' },
  { value: 'notes', label: 'Notes', desc: 'Remarks, comments, or discussions' },
  { value: 'owner', label: 'Owner', desc: 'Sales rep or assignee' },
  { value: 'skip', label: 'Skip Column', desc: 'Do not import this column' }
];

const SYNONYMS: Record<CRMField, string[]> = {
  name: ['name', 'fullname', 'customer', 'client', 'contact'],
  email: ['email', 'emailaddress', 'mail'],
  phone: ['phone', 'mobile', 'mobilenumber', 'cell', 'contactno'],
  company: ['company', 'organisation', 'organization'],
  notes: ['remarks', 'notes', 'comments', 'discussion'],
  owner: ['owner', 'salesrep', 'assignedto'],
  skip: []
};

function normalizeString(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export default function Home() {
  const [screen, setScreen] = useState<'upload' | 'preview' | 'confirm' | 'processing' | 'results'>('upload');
  const [fileName, setFileName] = useState<string>('');
  const [fileSize, setFileSize] = useState<string>('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [parsedRows, setParsedRows] = useState<Record<string, any>[]>([]);
  const [columnMapping, setColumnMapping] = useState<Record<string, CRMField>>({});
  
  // Processing States
  const [progress, setProgress] = useState<number>(0);
  const [progressText, setProgressText] = useState<string>('');
  
  // Results
  const [importedRecords, setImportedRecords] = useState<any[]>([]);
  const [skippedRecords, setSkippedRecords] = useState<any[]>([]);
  const [importCount, setImportCount] = useState<number>(0);
  const [skipCount, setSkipCount] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto mapping
  const autoMapHeaders = (csvHeaders: string[]) => {
    const mapping: Record<string, CRMField> = {};
    csvHeaders.forEach((header) => {
      const normalized = normalizeString(header);
      const matchedField = Object.keys(SYNONYMS).find((field) =>
        SYNONYMS[field as CRMField].includes(normalized)
      ) as CRMField | undefined;
      mapping[header] = matchedField || 'skip';
    });
    setColumnMapping(mapping);
  };

  const processCSVFile = (file: File) => {
    setFileName(file.name);
    setFileSize((file.size / 1024).toFixed(1) + ' KB');
    setErrorMessage('');

    Papa.parse(file, {
      header: true,
      skipEmptyLines: 'greedy',
      complete: (results) => {
        if (results.data?.length > 0 && results.meta.fields) {
          setHeaders(results.meta.fields);
          setParsedRows(results.data as Record<string, any>[]);
          autoMapHeaders(results.meta.fields);
          setScreen('preview');
        } else {
          setErrorMessage('Empty or invalid CSV file format.');
        }
      },
      error: (err) => setErrorMessage('Error parsing CSV: ' + err.message)
    });
  };

  const startImport = async () => {
    setScreen('processing');
    setProgress(5);
    setProgressText('preparing csv data for extraction...');

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 90) return prev;
        if (prev < 30) {
          setProgressText('initializing smart semantic mapping...');
          return prev + 5;
        } else if (prev < 70) {
          setProgressText('analyzing batch data (extracting statuses & details)...');
          return prev + 3;
        } else {
          setProgressText('finalizing validations and normalizing phone formats...');
          return prev + 1;
        }
      });
    }, 450);

    try {
      const mappedRows = parsedRows.map((row) => {
        const mappedRow: Record<string, any> = {};
        headers.forEach((header) => {
          if (columnMapping[header] !== 'skip') mappedRow[header] = row[header];
        });
        return mappedRow;
      });

      const mappedHeaders = headers.filter((h) => columnMapping[h] !== 'skip');

      const response = await fetch('/api/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ headers: mappedHeaders, rows: mappedRows })
      });

      clearInterval(timer);

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || 'Server error during import');
      }

      const result = await response.json();
      setProgress(100);
      setProgressText('import completed successfully!');
      
      setImportedRecords(result.records || []);
      setSkippedRecords(result.skipped || []);
      setImportCount(result.importCount || 0);
      setSkipCount(result.skipCount || 0);

      setTimeout(() => setScreen('results'), 500);

    } catch (err: any) {
      clearInterval(timer);
      console.error(err);
      setErrorMessage(err.message || 'import failed. check network status.');
      setScreen('confirm');
    }
  };

  const resetImporter = () => {
    setFileName('');
    setFileSize('');
    setHeaders([]);
    setParsedRows([]);
    setColumnMapping({});
    setImportedRecords([]);
    setSkippedRecords([]);
    setImportCount(0);
    setSkipCount(0);
    setErrorMessage('');
    setScreen('upload');
  };

  return (
    <div className="flex flex-col min-h-screen bg-paper relative overflow-hidden">
      {/* Blueprint Grid Background */}
      <div className="absolute inset-0 blueprint-grid opacity-[0.6] pointer-events-none z-0"></div>

      {/* Floating Navigation Pill (N5 Archetype) */}
      <nav className="fixed top-5 left-1/2 -translate-x-1/2 z-50 px-6 py-2.5 rounded-full border border-ink/8 bg-white/80 backdrop-blur-xl shadow-sm flex items-center gap-6 transition-all duration-300">
        <div className="flex items-center gap-2">
          <div className="h-5 w-5 rounded bg-gradient-to-tr from-accent to-accent-2 flex items-center justify-center shadow-sm">
            <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
          </div>
          <span className="text-[11px] font-black tracking-tight text-ink">groweasy</span>
        </div>
        <div className="h-3 w-px bg-ink/10"></div>
        <div className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
          <span className="mono-label text-[9px]">lpu pipeline active</span>
        </div>
      </nav>

      <main className="flex-1 max-w-4xl w-full mx-auto px-6 pt-24 pb-12 flex flex-col justify-center relative z-10">
        {errorMessage && (
          <div className="mb-6 p-4 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs flex gap-3 items-center">
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <span>{errorMessage}</span>
          </div>
        )}

        {/* SCREEN 1: UPLOAD */}
        {screen === 'upload' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center mt-8">
            <div className="md:col-span-7 flex flex-col gap-4 text-left">
              <span className="eyebrow">01 · ingestion module</span>
              <h2 className="hero__title">
                built to <em>ingest</em> and align coordinates in real time.
              </h2>
              <p className="text-sm text-ink-muted leading-relaxed max-w-md">
                an automated data refractor. maps header synonyms locally, parses ambiguous cell nodes via llama lpu models, and normalizes output structures.
              </p>

              {/* Meter Strip - Oscilloscope representation */}
              <aside className="border-t border-b border-ink/10 py-3 flex items-center justify-between gap-4 mt-2">
                <span className="mono-label text-[9px]">signal · 12.4 khz</span>
                <div className="flex gap-0.5 items-end h-5 flex-1 max-w-[200px]">
                  {Array.from({ length: 30 }).map((_, i) => {
                    const h = Math.abs(Math.sin(i * 0.15)) * 100;
                    return (
                      <span
                        key={i}
                        className="bg-accent rounded-[0.5px] w-full"
                        style={{ height: `${Math.max(10, h)}%`, opacity: 0.15 + (h / 120) }}
                      />
                    );
                  })}
                </div>
                <span className="mono-label text-[9px]">drift · 0.04 σ</span>
              </aside>
            </div>

            <div className="md:col-span-5">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files?.[0];
                  if (file?.name.endsWith('.csv')) processCSVFile(file);
                  else setErrorMessage('upload a valid csv file.');
                }}
                onClick={() => fileInputRef.current?.click()}
                className="hairline-card rounded-xl p-10 text-center cursor-pointer relative overflow-hidden group border border-ink/8"
              >
                {/* SVG Prism Refractor - Hallmark Apparatus Signature */}
                <div className="w-16 h-16 mx-auto mb-5 rounded-full bg-accent/5 flex items-center justify-center border border-accent/10 group-hover:scale-105 transition-transform duration-300">
                  <svg className="w-6 h-6 text-accent" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <polygon points="12,3 2,20 22,20" />
                    <line x1="12" y1="3" x2="12" y2="20" strokeDasharray="2 2" />
                    <path d="M2,12 Q12,12 22,15" strokeWidth="1" opacity="0.5" />
                  </svg>
                </div>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) processCSVFile(file);
                  }}
                  accept=".csv"
                  className="hidden"
                />
                <h3 className="text-sm font-black text-ink">drag & drop csv</h3>
                <p className="text-xs text-ink-muted mt-1">or browse device files</p>
                <div className="mt-6 flex justify-center gap-3 text-[9px] text-ink-muted font-semibold">
                  <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-accent"></span> local synonym scan</span>
                  <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-accent"></span> ai extraction</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SCREEN 2: PREVIEW */}
        {screen === 'preview' && (
          <div className="hairline-card rounded-xl p-6 md:p-8 flex flex-col gap-6 shadow-xl">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-ink/10 pb-5">
              <div>
                <span className="eyebrow">02 · schema allocation</span>
                <h2 className="text-lg font-bold text-ink mt-1">align structural fields</h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  verify localized fields. unmatched coordinates will fallback to llama model routing.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={resetImporter}
                  className="px-3.5 py-1.5 text-xs font-semibold text-ink-muted border border-ink/15 hover:bg-black/[0.02] rounded-lg transition-all"
                >
                  cancel
                </button>
                <button
                  onClick={() => setScreen('confirm')}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-accent hover:bg-accent/90 rounded-lg shadow-sm"
                >
                  save layout
                </button>
              </div>
            </div>

            {/* Config mapping grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {headers.map((header) => {
                const target = columnMapping[header] || 'skip';
                return (
                  <div key={header} className="p-4 rounded-xl border border-ink/6 bg-white flex flex-col gap-2 hover:border-ink/12 transition-all">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-bold text-ink truncate max-w-[70%]" title={header}>{header}</span>
                      <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold ${
                        target === 'skip' ? 'bg-slate-100 text-slate-400' : 'bg-accent/10 text-accent'
                      }`}>
                        {target === 'skip' ? 'skipping' : 'mapped'}
                      </span>
                    </div>
                    <select
                      value={target}
                      onChange={(e) => setColumnMapping(prev => ({ ...prev, [header]: e.target.value as CRMField }))}
                      className="w-full bg-paper border border-ink/10 text-ink text-xs rounded-lg px-2.5 py-1.5 outline-none focus:border-accent/40"
                    >
                      {CRM_FIELDS.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label} {f.value !== 'skip' ? `(${f.value})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>

            {/* Row preview */}
            <div>
              <h3 className="text-xs font-bold text-ink mb-2">csv input coordinates (first 5 records)</h3>
              <div className="overflow-x-auto rounded-xl border border-ink/10 bg-white">
                <table className="w-full text-left border-collapse text-[10px]">
                  <thead className="bg-paper border-b border-ink/10 text-ink-muted font-semibold">
                    <tr>
                      {headers.map((h) => <th key={h} className="p-3 whitespace-nowrap">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/6 text-ink-muted">
                    {parsedRows.slice(0, 5).map((row, idx) => (
                      <tr key={idx} className="hover:bg-black/[0.005]">
                        {headers.map((h) => <td key={h} className="p-3 truncate max-w-[150px]">{row[h] || '-'}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* SCREEN 3: CONFIRM */}
        {screen === 'confirm' && (
          <div className="max-w-md mx-auto w-full hairline-card rounded-xl p-6 md:p-8 flex flex-col gap-5 shadow-xl">
            <div className="text-center">
              <div className="w-10 h-10 rounded-full bg-accent/5 text-accent flex items-center justify-center mx-auto mb-3 border border-accent/10">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h2 className="text-lg font-bold text-ink">execute ai ingestion</h2>
              <p className="text-xs text-ink-muted mt-1">verify coordinates prior to model inference.</p>
            </div>

            <div className="border border-ink/10 rounded-xl bg-white p-4 divide-y divide-ink/10 text-xs">
              <div className="py-2 flex justify-between"><span className="text-ink-muted">file name</span><span className="font-semibold text-ink">{fileName}</span></div>
              <div className="py-2 flex justify-between"><span className="text-ink-muted">total rows</span><span className="font-semibold text-ink">{parsedRows.length} rows</span></div>
              <div className="py-2.5 flex flex-col gap-2">
                <span className="text-ink-muted">active mappings</span>
                <div className="flex flex-wrap gap-1.5 mt-0.5">
                  {Object.entries(columnMapping)
                    .filter(([_, f]) => f !== 'skip')
                    .map(([hdr, f]) => (
                      <span key={hdr} className="px-2 py-0.5 rounded bg-accent/5 border border-accent/10 text-accent text-[10px]">
                        {hdr} → <span className="font-bold text-ink">{f}</span>
                      </span>
                    ))}
                </div>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setScreen('preview')}
                className="flex-1 py-2 text-xs font-semibold text-ink-muted border border-ink/10 hover:bg-black/[0.02] rounded-lg transition-colors"
              >
                back
              </button>
              <button
                onClick={startImport}
                className="flex-1 py-2 text-xs font-semibold text-white bg-accent hover:bg-accent/90 rounded-lg shadow-sm"
              >
                start engine
              </button>
            </div>
          </div>
        )}

        {/* SCREEN 4: PROCESSING */}
        {screen === 'processing' && (
          <div className="max-w-xs mx-auto w-full hairline-card rounded-xl p-6 text-center flex flex-col gap-5 shadow-xl relative overflow-hidden">
            <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-accent to-accent-2 progress-active"></div>
            <div className="w-10 h-10 rounded-xl bg-accent/5 border border-accent/10 flex items-center justify-center mx-auto">
              <svg className="w-5 h-5 text-accent animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            </div>
            <div>
              <h2 className="text-xs font-bold text-ink">refracting logs</h2>
              <p className="text-[10px] text-ink-muted mt-1 max-w-[200px] mx-auto">{progressText}</p>
            </div>
            <div className="space-y-1.5">
              <div className="w-full bg-slate-200/80 border border-slate-300/40 rounded-full h-1.5 overflow-hidden p-0.5">
                <div className="bg-gradient-to-r from-accent to-accent-2 h-full rounded-full transition-all duration-300" style={{ width: `${progress}%` }}></div>
              </div>
              <span className="text-[10px] font-bold text-ink-muted">{progress}%</span>
            </div>
          </div>
        )}

        {/* SCREEN 5: RESULTS */}
        {screen === 'results' && (
          <div className="hairline-card rounded-xl p-6 md:p-8 flex flex-col gap-6 shadow-xl">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-ink/10 pb-5">
              <div>
                <span className="eyebrow">03 · processing finished</span>
                <h2 className="text-lg font-bold text-ink mt-1">ingestion ledger</h2>
                <p className="text-xs text-ink-muted mt-0.5">lpu batch semantic extraction complete.</p>
              </div>
              <button
                onClick={resetImporter}
                className="px-4 py-2 text-xs font-semibold text-white bg-accent hover:bg-accent/90 rounded-lg shadow-sm"
              >
                process new file
              </button>
            </div>

            {/* Scorecard grid - Three Stat Row (Signature 7) */}
            <div className="grid grid-cols-3 divide-x divide-ink/10 border-t border-b border-ink/10 py-5">
              <div className="text-center">
                <span className="stat__label">total evaluated</span>
                <p className="text-3xl font-normal text-ink mt-1 font-display tabular-nums">{parsedRows.length}</p>
              </div>
              <div className="text-center">
                <span className="stat__label">ingested records</span>
                <p className="text-3xl font-normal text-emerald-600 mt-1 font-display tabular-nums">{importCount}</p>
              </div>
              <div className="text-center">
                <span className="stat__label">discarded lines</span>
                <p className="text-3xl font-normal text-amber-600 mt-1 font-display tabular-nums">{skipCount}</p>
              </div>
            </div>

            {/* Ledger Lists */}
            <div className="flex flex-col gap-6">
              {/* Table 1: Ingested Leads */}
              <div>
                <h3 className="text-xs font-bold text-ink mb-2 flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span> successfully mapped records ({importCount})
                </h3>
                <div className="overflow-x-auto rounded-xl border border-ink/10 bg-white max-h-[300px]">
                  <table className="w-full text-left border-collapse text-[10px]">
                    <thead className="bg-paper border-b border-ink/10 text-ink-muted font-semibold sticky top-0 z-10">
                      <tr>
                        <th className="p-3">name</th>
                        <th className="p-3">email</th>
                        <th className="p-3">phone</th>
                        <th className="p-3">code</th>
                        <th className="p-3">company</th>
                        <th className="p-3">assignee</th>
                        <th className="p-3">status</th>
                        <th className="p-3">cleaned notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink/6 text-ink-muted">
                      {importedRecords.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="p-8 text-center text-slate-400">no records successfully ingested.</td>
                        </tr>
                      ) : (
                        importedRecords.map((rec, i) => (
                          <tr key={i} className="hover:bg-black/[0.005]">
                            <td className="p-3 font-semibold text-ink">{rec.name}</td>
                            <td className="p-3 text-ink-muted">{rec.email || '-'}</td>
                            <td className="p-3 text-ink-muted">{rec.phone || '-'}</td>
                            <td className="p-3 text-ink-muted">{rec.country_code || '-'}</td>
                            <td className="p-3 text-ink-muted">{rec.company || '-'}</td>
                            <td className="p-3 text-ink-muted">{rec.owner}</td>
                            <td className="p-3">
                              <span className={`px-2 py-0.5 rounded font-bold text-[8px] ${
                                rec.crm_status === 'GOOD_LEAD_FOLLOW_UP' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                rec.crm_status === 'SALE_DONE' ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' :
                                rec.crm_status === 'DID_NOT_CONNECT' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                                'bg-red-50 text-red-700 border border-red-200'
                              }`}>
                                {rec.crm_status}
                              </span>
                            </td>
                            <td className="p-3 text-ink-muted max-w-[200px] truncate" title={rec.notes}>{rec.notes || '-'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Table 2: Skipped leads */}
              <div>
                <h3 className="text-xs font-bold text-ink mb-2 flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500"></span> discarded coordinate lines ({skipCount})
                </h3>
                <div className="overflow-x-auto rounded-xl border border-ink/10 bg-white max-h-[200px]">
                  <table className="w-full text-left border-collapse text-[10px]">
                    <thead className="bg-paper border-b border-ink/10 text-ink-muted font-semibold sticky top-0 z-10">
                      <tr>
                        <th className="p-3 w-16">row</th>
                        <th className="p-3 text-red-600">rejection reason</th>
                        <th className="p-3">raw log row content</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink/6 text-ink-muted">
                      {skippedRecords.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="p-6 text-center text-slate-400">no rows discarded.</td>
                        </tr>
                      ) : (
                        skippedRecords.map((item, i) => (
                          <tr key={i} className="hover:bg-black/[0.005]">
                            <td className="p-3 font-mono">#{i + 1}</td>
                            <td className="p-3 text-red-600 font-semibold">{item.reason}</td>
                            <td className="p-3 font-mono text-[9px] break-all max-w-md">{JSON.stringify(item.record)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Atmospheric Statement Footer (Ft5 Archetype) */}
      <footer className="mt-auto py-8 border-t border-ink/10 bg-paper text-center text-ink-muted text-[11px] relative z-10">
        <p className="max-w-md mx-auto leading-relaxed">
          built for daytime lead ingestion. clean, validated coordinate mapping on groq's high-speed lpu pipeline.
        </p>
      </footer>
    </div>
  );
}
