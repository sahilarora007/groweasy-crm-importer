import express from 'express';
import cors from 'cors';
import { z } from 'zod';

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

const synonyms: Record<string, string[]> = {
  name: ['name', 'fullname', 'customer', 'client', 'contact'],
  email: ['email', 'emailaddress', 'mail'],
  phone: ['phone', 'mobile', 'mobilenumber', 'cell', 'contactno'],
  company: ['company', 'organisation', 'organization'],
  notes: ['remarks', 'notes', 'comments', 'discussion'],
  owner: ['owner', 'salesrep', 'assignedto']
};

function normalizeString(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function mapHeadersLocally(headers: string[]): { mapping: Record<string, string>; unmapped: string[] } {
  const mapping: Record<string, string> = {};
  const unmapped: string[] = [];

  for (const header of headers) {
    const normalized = normalizeString(header);
    let matchedField: string | null = null;

    for (const [field, synonymList] of Object.entries(synonyms)) {
      if (synonymList.includes(normalized)) {
        matchedField = field;
        break;
      }
    }

    if (matchedField) {
      mapping[header] = matchedField;
    } else {
      unmapped.push(header);
    }
  }

  return { mapping, unmapped };
}

function cleanJsonResponse(text: string): string {
  let clean = text.trim();
  if (clean.startsWith('```json')) {
    clean = clean.substring(7);
  } else if (clean.startsWith('```')) {
    clean = clean.substring(3);
  }
  if (clean.endsWith('```')) {
    clean = clean.slice(0, -3);
  }
  return clean.trim();
}

async function callGroq(messages: { role: string; content: string }[], responseFormat?: { type: 'json_object' }) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured');
  }

  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'llama-3.1-8b-instant',
      messages,
      response_format: responseFormat,
      temperature: 0,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Groq API error: ${response.status} ${response.statusText} - ${errorText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

async function mapHeadersWithAI(headers: string[], sampleRows: any[]): Promise<Record<string, string>> {
  const messages = [
    {
      role: 'system',
      content: `You are an expert data mapping assistant.
Your task is to map CSV headers to standard CRM schema fields:
Allowed CRM fields:
- name
- email
- phone
- company
- notes
- owner

Rules:
1. Respond with ONLY a JSON object mapping the CSV headers to CRM fields.
2. If a header does not match any allowed CRM fields, map it to null.
3. Do not invent other fields.
4. Return ONLY valid JSON, no markdown formatting (no \`\`\`json blocks), no extra prose.

Example output:
{
  "Client": "name",
  "Cell": "phone",
  "Discussion": "notes",
  "UnrelatedField": null
}`
    },
    {
      role: 'user',
      content: `CSV Headers: ${JSON.stringify(headers)}
Sample data (first 5 rows): ${JSON.stringify(sampleRows)}`
    }
  ];

  try {
    const responseText = await callGroq(messages, { type: 'json_object' });
    return JSON.parse(cleanJsonResponse(responseText));
  } catch (err) {
    console.error('Groq AI header mapping failed:', err);
    return {};
  }
}

async function processBatchWithAI(batch: any[]): Promise<any[]> {
  const messages = [
    {
      role: 'system',
      content: `You are an information extraction engine. Standardize and enrich the CRM records.
For each record in the provided JSON array:
1. Determine the "crm_status" field based on the "notes" field. The status MUST be one of:
   - GOOD_LEAD_FOLLOW_UP (use for positive interest, follow-ups, meetings booked, questions asked)
   - DID_NOT_CONNECT (use for busy, no response, voicemail, left message)
   - BAD_LEAD (use for wrong number, not interested, spam, unsubscribe)
   - SALE_DONE (use for closed deals, purchase made, payment done)
   Default to GOOD_LEAD_FOLLOW_UP if the status is ambiguous or notes are empty.
2. Clean and format these fields:
   - "name": Capitalize first letters properly (e.g. "john doe" -> "John Doe").
   - "company": Clean up company name suffix or spacing (e.g. "acme corp  " -> "Acme Corp").
   - "owner": Clean/capitalize name.
   - "notes": Standardize and clean the text.
3. Keep all other fields unchanged.
4. Return a JSON object with a single key "records" containing the array of processed records. Do not output anything else.

Example output:
{
  "records": [
    {
      "name": "John Doe",
      "email": "john@doe.com",
      "phone": "+15551234",
      "company": "Acme Corp",
      "notes": "Interested in pricing. Call next week.",
      "owner": "Alice Smith",
      "crm_status": "GOOD_LEAD_FOLLOW_UP"
    }
  ]
}`
    },
    {
      role: 'user',
      content: JSON.stringify(batch)
    }
  ];

  try {
    const responseText = await callGroq(messages, { type: 'json_object' });
    const parsed = JSON.parse(cleanJsonResponse(responseText));
    return parsed.records || batch;
  } catch (err) {
    console.error('Failed to parse AI batch processing JSON:', err);
    return batch.map(record => ({
      ...record,
      crm_status: record.crm_status || 'GOOD_LEAD_FOLLOW_UP'
    }));
  }
}

function normalizePhone(phoneStr: string | null | undefined): { normalized: string | null; countryCode: string | null } {
  if (!phoneStr) return { normalized: null, countryCode: null };
  const clean = phoneStr.replace(/[^\d+]/g, '');
  if (!clean) return { normalized: null, countryCode: null };

  let countryCode: string | null = null;
  let normalized = clean;

  if (clean.startsWith('+')) {
    if (clean.startsWith('+1')) countryCode = '+1';
    else if (clean.startsWith('+91')) countryCode = '+91';
    else if (clean.startsWith('+44')) countryCode = '+44';
    else {
      if (clean.length > 11) countryCode = clean.substring(0, 4);
      else countryCode = clean.substring(0, 3);
    }
  } else {
    if (clean.length === 11 && clean.startsWith('1')) {
      countryCode = '+1';
      normalized = '+' + clean;
    } else if (clean.length === 12 && clean.startsWith('91')) {
      countryCode = '+91';
      normalized = '+' + clean;
    } else if (clean.length === 10) {
      normalized = clean;
    }
  }

  return { normalized, countryCode };
}

const emailValidator = z.string().email();

app.post('/api/import', async (req, res) => {
  try {
    const { rows, headers } = req.body;
    if (!rows || !Array.isArray(rows) || !headers || !Array.isArray(headers)) {
      return res.status(400).json({ error: 'Missing rows or headers' });
    }

    // Step 1: Synonym mapping
    const localMappingResult = mapHeadersLocally(headers);
    let finalMapping = { ...localMappingResult.mapping };

    // Step 2: Groq Mapping Fallback if unmapped headers exist
    if (localMappingResult.unmapped.length > 0) {
      const sampleRows = rows.slice(0, 5);
      const aiMapping = await mapHeadersWithAI(localMappingResult.unmapped, sampleRows);
      
      // Merge AI mapping for unmapped fields
      for (const [header, field] of Object.entries(aiMapping)) {
        if (field && !finalMapping[header]) {
          finalMapping[header] = field;
        }
      }
    }

    // Map each row to intermediate crm record
    const crmRecords = rows.map((row: any) => {
      const record: Record<string, any> = {
        name: null,
        email: null,
        phone: null,
        company: null,
        notes: null,
        owner: null
      };

      for (const [header, val] of Object.entries(row)) {
        const field = finalMapping[header];
        if (field) {
          record[field] = val ? String(val).trim() : null;
        }
      }
      return record;
    });

    // Step 3: Batch row processing
    const processedRecords: any[] = [];
    const batchSize = 25;

    for (let i = 0; i < crmRecords.length; i += batchSize) {
      const batch = crmRecords.slice(i, i + batchSize);
      const processedBatch = await processBatchWithAI(batch);
      processedRecords.push(...processedBatch);
    }

    // Step 4: Validation & Normalization
    const imported: any[] = [];
    const skipped: any[] = [];

    const allowedStatuses = ['GOOD_LEAD_FOLLOW_UP', 'DID_NOT_CONNECT', 'BAD_LEAD', 'SALE_DONE'];

    for (const record of processedRecords) {
      const email = record.email;
      const phone = record.phone;

      // Skip rule: neither email nor phone
      if (!email && !phone) {
        skipped.push({
          record,
          reason: 'Missing both email and phone number'
        });
        continue;
      }

      // Validate email if present
      let validEmail: string | null = null;
      if (email) {
        try {
          validEmail = emailValidator.parse(email);
        } catch {
          // Keep record, but invalid email is nullified if phone exists
          if (!phone) {
            skipped.push({
              record,
              reason: 'Invalid email and no phone number'
            });
            continue;
          }
        }
      }

      // Normalize phone
      const phoneInfo = normalizePhone(phone);

      // Validate status
      let crm_status = record.crm_status;
      if (!allowedStatuses.includes(crm_status)) {
        crm_status = 'GOOD_LEAD_FOLLOW_UP';
      }

      imported.push({
        name: record.name || 'Unknown Contact',
        email: validEmail,
        phone: phoneInfo.normalized,
        country_code: phoneInfo.countryCode,
        company: record.company,
        notes: record.notes,
        owner: record.owner || 'Unassigned',
        crm_status
      });
    }

    return res.json({
      records: imported,
      skipped,
      importCount: imported.length,
      skipCount: skipped.length
    });
  } catch (err: any) {
    console.error('Import processing failed:', err);
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
});

export default app;

export const config = {
  api: {
    bodyParser: false,
    externalResolver: true,
  },
};
