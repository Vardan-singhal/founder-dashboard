// Demo company: Nexora Interiors & Facility Services (Pune). All timestamps are relative to seed time.
import { addMinutes, addDays, subDays, setHours, setMinutes, startOfDay } from 'date-fns';
import { DEFAULT_SETTINGS, MODULES, ACTIONS } from '@/lib/constants';
import { avatarColors } from '@/lib/utils';

export const SEED_VERSION = 9;

export function emptyWorkspace() {
  return {
    version: SEED_VERSION,
    companies: [], departments: [], users: [], websites: [], leads: [], enquiries: [], submissions: [],
    clients: [], projects: [], tasks: [], meetings: [], visits: [], shifts: [], pings: [],
    notifications: [], activities: [], workspaceConfig: {}, passwords: {},
  };
}
const CO = 'co1';

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const PLACES = [
  { name: 'Koregaon Park', lat: 18.5362, lng: 73.8939, address: 'Lane 7, Koregaon Park, Pune 411001' },
  { name: 'Hinjewadi Phase 1', lat: 18.5912, lng: 73.7389, address: 'Rajiv Gandhi Infotech Park, Hinjewadi, Pune 411057' },
  { name: 'Baner', lat: 18.559, lng: 73.7868, address: 'Baner Road, Baner, Pune 411045' },
  { name: 'Kothrud', lat: 18.5074, lng: 73.8077, address: 'Paud Road, Kothrud, Pune 411038' },
  { name: 'Viman Nagar', lat: 18.5679, lng: 73.9143, address: 'Phoenix Marketcity Rd, Viman Nagar, Pune 411014' },
  { name: 'Hadapsar', lat: 18.5089, lng: 73.926, address: 'Magarpatta Road, Hadapsar, Pune 411028' },
  { name: 'Shivajinagar', lat: 18.5308, lng: 73.8475, address: 'FC Road, Shivajinagar, Pune 411005' },
  { name: 'Wakad', lat: 18.5975, lng: 73.7898, address: 'Datta Mandir Road, Wakad, Pune 411057' },
  { name: 'Kharadi', lat: 18.5515, lng: 73.9345, address: 'EON IT Park Road, Kharadi, Pune 411014' },
  { name: 'Aundh', lat: 18.5593, lng: 73.8078, address: 'DP Road, Aundh, Pune 411007' },
  { name: 'Magarpatta', lat: 18.5151, lng: 73.929, address: 'Cybercity, Magarpatta, Pune 411013' },
  { name: 'Camp', lat: 18.5167, lng: 73.88, address: 'MG Road, Camp, Pune 411001' },
];
const FIRST = ['Aarav', 'Ishita', 'Rahul', 'Meera', 'Siddharth', 'Pooja', 'Nikhil', 'Ananya', 'Varun', 'Kavya', 'Manish', 'Ritika', 'Harsh', 'Divya', 'Sanjay', 'Tanvi', 'Aditya', 'Shreya', 'Rajesh', 'Nandini', 'Omkar', 'Sakshi', 'Yash', 'Aditi', 'Gaurav', 'Priyanka', 'Kunal', 'Swati', 'Abhishek', 'Pallavi', 'Rohit', 'Mansi', 'Tushar', 'Rupali', 'Akash', 'Snehal', 'Deepak', 'Komal', 'Prasad', 'Madhuri', 'Sameer', 'Jyoti', 'Vishal', 'Anjali'];
const LAST = ['Shah', 'Bhosale', 'Agarwal', 'Jadhav', 'Iyer', 'Kadam', 'Gupta', 'Pawar', 'Menon', 'Chavan', 'Verma', 'Shinde', 'Reddy', 'Gaikwad', 'Saxena', 'More', 'Bhatt', 'Thorat', 'Khanna', 'Salunkhe', 'Mishra', 'Deshpande'];
const COMPANIES = ['Trident Dental Clinic', 'Brewhouse Cafe', 'Zenith Coworks', 'Lotus Wellness Spa', 'Apex Law Associates', 'Bloom Preschool', 'Urban Fitness Studio', 'Sapphire Jewellers', 'Nirvana Salon', 'Meridian Consultants', 'GreenLeaf Organics', 'Pixel Studio Pvt Ltd', 'Harmony Diagnostics', 'SkyBridge Logistics', 'Crescent Bakers', 'Vertex Chartered Accountants', 'Orchid Boutique Hotel', 'Infinity Tech Labs', 'Riverside Restaurant', 'Prime Realty', 'Nova Pharmacy', 'Elevate Academy', 'Summit Architects', 'Pearl Optics', 'Fusion Eatery', 'Stellar Insurance Brokers', 'Maple Pediatrics', 'Quantum Coaching Classes', 'Ivory Interiors Showroom', 'Bluewater Pools', 'Golden Grain Foods', 'Kinetic Physio Centre', 'Aroma Tea House', 'Cobalt Advertising', 'Everest Travels', 'Silverline Printers', 'Oakwood Furniture', 'Radiant Skin Clinic', 'Metro Auto Care', 'Pinnacle HR Services', 'Lumen Lighting Co', 'Terra Landscapes', 'Clover Daycare', 'Atlas Sports Arena'];
const MESSAGES = ['We are opening a new branch and need a complete interior fit-out. Please share your process and timelines.', 'Looking for annual facility maintenance for our office (approx 4,000 sq ft).', 'Need a quote for reception and workstation redesign.', 'Interested in your modular office package shown on the website.', 'Our clinic needs renovation within 6 weeks. Can someone visit this week?', 'Want deep cleaning + pest control contract for 2 floors.', 'Please call back regarding cafe interior design.', 'Need false ceiling and lighting work for a 1,200 sq ft showroom.', 'Requesting a site survey for our new coworking space.', 'We saw your Hinjewadi project. Need similar for our Baner office.', 'Looking for turnkey interiors for a boutique hotel lobby.', 'Need a proposal for school classroom furniture and painting.'];

export function defaultPermissions() {
  const perm = (list) => Object.fromEntries(MODULES.map((m) => [m.key, Object.fromEntries(ACTIONS.map((a) => [a, !!list[m.key]?.includes(a)]))]));
  return {
    owner: perm(Object.fromEntries(MODULES.map((m) => [m.key, ACTIONS]))),
    manager: perm({ dashboard: ['view'], leads: ACTIONS, enquiries: ['view', 'create', 'assign'], clients: ['view', 'create', 'edit'], invoices: ['view', 'create'], quotations: ['view', 'create'], projects: ['view', 'create', 'edit', 'assign'], tasks: ACTIONS, meetings: ACTIONS, visits: ACTIONS, tracking: ['view'], employees: ['view', 'create', 'edit'], action_centre: ['view'], reports: ['view'], activity: ['view'], settings: ['view'] }),
    employee: perm({ dashboard: ['view'], leads: ['view', 'create', 'edit'], enquiries: ['view'], clients: ['view'], projects: ['view'], tasks: ['view', 'create', 'edit'], meetings: ['view', 'create', 'edit'], visits: ['view', 'edit'], tracking: ['view'], action_centre: ['view'], settings: ['view'] }),
  };
}

export function buildSeed(now = new Date()) {
  const r = rng(42);
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const iso = (d) => new Date(d).toISOString();
  const ago = (days, mins = 0) => iso(addMinutes(subDays(now, days), -mins));
  const inMin = (m) => iso(addMinutes(now, m));
  const dayAt = (offset, h, m = 0) => iso(setMinutes(setHours(startOfDay(addDays(now, offset)), h), m));
  const phone = (i) => `+91 98${String(22000000 + i * 7919).slice(0, 8)}`;
  let ids = {}; const id = (p) => { ids[p] = (ids[p] || 0) + 1; return `${p}${ids[p]}`; };

  const company = { id: CO, name: 'Nexora Interiors & Facility Services Pvt Ltd', industry: 'Interior fit-outs & facility management', city: 'Pune', address: '3rd Floor, Pride Icon, Kharadi, Pune 411014', phone: '+91 20 4890 1200', email: 'hello@nexorainteriors.in', website: 'https://nexorainteriors.in', createdAt: ago(400) };
  const mkUser = (i, o) => ({ id: `u${i}`, companyId: CO, status: 'active', avatarColor: avatarColors[(i - 1) % avatarColors.length], consentAcceptedAt: null, createdAt: ago(380 - i * 10), phone: phone(100 + i), ...o });
  const users = [
    mkUser(1, { name: 'Rohan Deshmukh', email: 'rohan@nexorainteriors.in', role: 'owner', designation: 'Founder & CEO', reportingManagerId: null }),
    mkUser(2, { name: 'Priya Kulkarni', email: 'priya@nexorainteriors.in', role: 'manager', designation: 'Sales Manager', reportingManagerId: 'u1' }),
    mkUser(3, { name: 'Amit Joshi', email: 'amit@nexorainteriors.in', role: 'manager', designation: 'Delivery Manager', reportingManagerId: 'u1' }),
    mkUser(4, { name: 'Sneha Patil', email: 'sneha@nexorainteriors.in', role: 'employee', designation: 'Sales Executive', reportingManagerId: 'u2', consentAcceptedAt: ago(20) }),
    mkUser(5, { name: 'Karan Mehta', email: 'karan@nexorainteriors.in', role: 'employee', designation: 'Sales Executive', reportingManagerId: 'u2', consentAcceptedAt: ago(18) }),
    mkUser(6, { name: 'Arjun Nair', email: 'arjun@nexorainteriors.in', role: 'employee', designation: 'Field Sales Executive', reportingManagerId: 'u2' }),
    mkUser(7, { name: 'Vikram Rao', email: 'vikram@nexorainteriors.in', role: 'employee', designation: 'Site Engineer', reportingManagerId: 'u3' }),
    mkUser(8, { name: 'Neha Sharma', email: 'neha@nexorainteriors.in', role: 'employee', designation: 'Interior Designer', reportingManagerId: 'u3' }),
  ];
  const SALES = ['u4', 'u5', 'u6'];
  const websites = [
    { id: 'w1', companyId: CO, label: 'Main website', domain: 'nexorainteriors.in', allowedDomains: ['nexorainteriors.in', 'www.nexorainteriors.in'], keyHint: 'a9f3', secret: 'fos_live_w1_7c1e5a9f3', active: true, createdAt: ago(200), submissionsCount: 9, lastSubmissionAt: ago(0, 95) },
    { id: 'w2', companyId: CO, label: 'Office fit-out landing page', domain: 'offices.nexorainteriors.in', allowedDomains: ['offices.nexorainteriors.in'], keyHint: '2b7d', secret: 'fos_live_w2_d4e8f2b7d', active: true, createdAt: ago(60), submissionsCount: 3, lastSubmissionAt: ago(1, 40) },
  ];

  // ---- Leads (44) ----
  const stagePlan = [...Array(5).fill('new'), ...Array(5).fill('new'), ...Array(9).fill('contacted'), ...Array(7).fill('proposal'), ...Array(6).fill('negotiation'), ...Array(7).fill('won'), ...Array(5).fill('lost')];
  const order = ['new', 'contacted', 'proposal', 'negotiation'];
  const leads = stagePlan.map((stage, i) => {
    const isWeb = i < 12; const createdDays = i < 5 ? r() * 2 : 3 + Math.floor(r() * 85);
    const createdAt = ago(createdDays, Math.floor(r() * 600));
    const unassigned = i < 5;
    const assigneeId = unassigned ? null : pick(SALES);
    const name = `${FIRST[i]} ${LAST[i % LAST.length]}`;
    const history = []; let prev = null;
    const path = stage === 'won' || stage === 'lost' ? [...order.slice(0, stage === 'won' ? 4 : 1 + Math.floor(r() * 3)), stage] : order.slice(0, order.indexOf(stage) + 1);
    path.forEach((st, k) => { history.push({ from: prev, to: st, at: iso(addDays(new Date(createdAt), k * 4)), by: assigneeId || 'u2', note: k === 0 ? 'Lead created' : '' }); prev = st; });
    const lastAct = stage === 'contacted' && i % 3 === 0 ? ago(9 + Math.floor(r() * 6)) : ago(Math.floor(r() * 4), Math.floor(r() * 300));
    const followUps = [];
    if (['contacted', 'proposal', 'negotiation'].includes(stage)) {
      if (i % 4 === 0) followUps.push({ id: id('fu'), date: ago(1, 120), note: 'Call to confirm site visit slot', status: 'pending', createdAt: ago(3) });
      if (i % 4 === 1) followUps.push({ id: id('fu'), date: inMin(90 + (i % 5) * 60), note: 'Share revised layout and quotation', status: 'pending', createdAt: ago(2) });
      if (i % 4 === 2) followUps.push({ id: id('fu'), date: iso(addDays(now, 2)), note: 'Follow up on proposal feedback', status: 'pending', createdAt: ago(1) });
      followUps.push({ id: id('fu'), date: ago(5), note: 'Intro call', status: 'done', doneAt: ago(5), createdAt: ago(7) });
    }
    const interactions = [{ id: id('int'), type: isWeb ? 'enquiry' : 'call', summary: isWeb ? `Website enquiry: ${MESSAGES[i % MESSAGES.length]}` : 'Introductory call, understood requirement', at: createdAt, by: assigneeId || null }];
    if (!['new'].includes(stage)) interactions.push({ id: id('int'), type: pick(['call', 'whatsapp', 'email', 'meeting']), summary: pick(['Shared company profile and past work', 'Discussed scope and budget range', 'Client asked for a site survey', 'Sent initial layout concepts']), at: lastAct, by: assigneeId });
    const proposalApproval = stage === 'proposal' && (i === 19 || i === 21) ? { status: 'pending', note: 'Proposal ready: 2,400 sq ft office fit-out, 8 weeks', requestedAt: ago(0, 200 + i * 10), requestedBy: assigneeId, reviewedAt: null, reviewedBy: null, comment: '' }
      : stage === 'proposal' && i === 23 ? { status: 'sent_back', note: 'Proposal v1', requestedAt: ago(2), requestedBy: assigneeId, reviewedAt: ago(1), reviewedBy: 'u2', comment: 'Add a phased delivery option and warranty terms.' }
      : stage === 'negotiation' || stage === 'won' ? { status: 'approved', note: 'Proposal approved', requestedAt: ago(10), requestedBy: assigneeId, reviewedAt: ago(9), reviewedBy: 'u2', comment: 'Good to go.' } : { status: 'none' };
    return {
      id: `l${i + 1}`, companyId: CO, name, company: COMPANIES[i], phone: phone(i), email: `${FIRST[i].toLowerCase()}@${COMPANIES[i].toLowerCase().replace(/[^a-z]/g, '')}.com`,
      source: isWeb ? 'website' : pick(['referral', 'cold_call', 'social', 'walk_in', 'event', 'other']),
      sourceMeta: isWeb ? { websiteId: i % 4 === 3 ? 'w2' : 'w1', campaign: pick(['google_ads_office', 'instagram_reels', 'organic', 'diwali_offer']), pageUrl: pick(['/contact', '/services/office-interiors', '/landing/office-fitout', '/portfolio']) } : {},
      stage, assigneeId, notes: pick(['Prefers WhatsApp updates.', 'Decision maker is the founder.', 'Budget to be confirmed.', '']),
      lostReason: stage === 'lost' ? pick(['Budget too high', 'Chose competitor', 'No response', 'Timing not right']) : null,
      revisit: stage === 'lost' && i % 2 === 0 ? { flag: true, date: iso(addDays(now, 20 + i)) } : { flag: false, date: null },
      proposalApproval, stageHistory: history, followUps, interactions, clientId: null, duplicateFlag: false,
      lastActivityAt: stage === 'new' ? createdAt : lastAct, createdAt, updatedAt: lastAct, createdBy: isWeb ? null : assigneeId || 'u2',
    };
  });
  // Duplicate enquiry: attaches to lead l16 (contacted) instead of creating a new lead.
  const dupLead = leads[15]; dupLead.duplicateFlag = true;
  dupLead.interactions.push({ id: id('int'), type: 'enquiry', summary: 'Repeat website enquiry (duplicate phone): "Any update on our requirement? Please call."', at: ago(0, 95), by: null, meta: { duplicate: true } });
  dupLead.lastActivityAt = ago(0, 95);

  // ---- Enquiries (12 + 1 duplicate) ----
  const enquiries = leads.slice(0, 12).map((l, i) => ({
    id: `e${i + 1}`, companyId: CO, websiteId: l.sourceMeta.websiteId, name: l.name, phone: l.phone, email: l.email, message: MESSAGES[i % MESSAGES.length],
    pageUrl: `https://${websites.find((w) => w.id === l.sourceMeta.websiteId).domain}${l.sourceMeta.pageUrl}`, campaign: l.sourceMeta.campaign, tags: [l.sourceMeta.campaign, i % 3 ? 'contact_form' : 'quote_form'],
    receivedAt: l.createdAt, leadId: l.id, status: 'new_lead', duplicateOfLeadId: null,
    raw: { form: i % 3 ? 'contact_form' : 'quote_form', fields: { full_name: l.name, phone: l.phone, email: l.email, message: MESSAGES[i % MESSAGES.length], area_sqft: 800 + i * 350 }, utm_source: l.sourceMeta.campaign.split('_')[0], user_agent: 'Mozilla/5.0 (Linux; Android 14) Chrome/124', ip: `103.21.${i + 10}.44` },
  }));
  enquiries.unshift({ id: 'e13', companyId: CO, websiteId: 'w1', name: dupLead.name, phone: dupLead.phone, email: dupLead.email, message: 'Any update on our requirement? Please call.', pageUrl: 'https://nexorainteriors.in/contact', campaign: 'organic', tags: ['organic', 'contact_form'], receivedAt: ago(0, 95), leadId: dupLead.id, status: 'attached_duplicate', duplicateOfLeadId: dupLead.id, raw: { form: 'contact_form', fields: { full_name: dupLead.name, phone: dupLead.phone, message: 'Any update on our requirement? Please call.' }, ip: '103.21.77.12' } });
  const submissions = enquiries.map((e) => ({ id: `sub_${e.id}`, companyId: CO, websiteId: e.websiteId, receivedAt: e.receivedAt, status: e.status === 'attached_duplicate' ? 'duplicate' : 'accepted', enquiryId: e.id, leadId: e.leadId, payload: e.raw, source: 'form' }));

  // ---- Clients (12) ----
  const wonLeads = leads.filter((l) => l.stage === 'won');
  const clients = Array.from({ length: 12 }, (_, i) => {
    const l = wonLeads[i]; const p = PLACES[i % PLACES.length]; const n = 30 + i;
    const c = { id: `c${i + 1}`, companyId: CO, name: l ? l.name : `${FIRST[n]} ${LAST[n % LAST.length]}`, company: l ? l.company : COMPANIES[n], industry: pick(['Healthcare', 'Hospitality', 'IT services', 'Education', 'Retail', 'Professional services']),
      address: p.address, city: 'Pune', lat: p.lat, lng: p.lng, phone: l ? l.phone : phone(n), email: l ? l.email : `${FIRST[n].toLowerCase()}@${COMPANIES[n].toLowerCase().replace(/[^a-z]/g, '')}.com`,
      ownerUserId: l ? l.assigneeId : pick(SALES), leadId: l ? l.id : null, status: i === 11 ? 'inactive' : 'active', notes: 'Annual maintenance contract discussed.',
      contacts: [{ id: id('ct'), name: l ? l.name : `${FIRST[n]} ${LAST[n % LAST.length]}`, role: 'Owner', phone: l ? l.phone : phone(n), email: l ? l.email : '', primary: true }, { id: id('ct'), name: `${pick(FIRST)} ${pick(LAST)}`, role: 'Admin / Accounts', phone: phone(200 + i), email: '', primary: false }],
      interactions: [{ id: id('int'), type: 'note', summary: 'Client onboarded. Kick-off call scheduled.', at: ago(30 + i * 5), by: 'u2' }, { id: id('int'), type: 'call', summary: 'Discussed site readiness and access timings.', at: ago(5 + i), by: l ? l.assigneeId : 'u4' }],
      createdAt: ago(40 + i * 12) };
    if (l) l.clientId = c.id;
    return c;
  });

  // ---- Projects (8) ----
  const pStatus = ['active', 'active', 'active', 'active', 'planning', 'review', 'on_hold', 'completed'];
  const projects = pStatus.map((status, i) => ({
    id: `p${i + 1}`, companyId: CO, name: `${clients[i].company} – ${pick(['Office fit-out', 'Clinic renovation', 'Showroom interiors', 'Facility maintenance (AMC)', 'Reception redesign', 'Cafe interiors'])}`,
    clientId: clients[i].id, managerId: i < 6 ? 'u3' : 'u2', memberIds: i < 6 ? ['u7', 'u8', ...(i % 2 ? ['u4'] : [])] : ['u5', 'u6', 'u7'], status, priority: pick(['medium', 'high', 'urgent', 'low']),
    startDate: ago(50 - i * 5), deadline: status === 'completed' ? ago(10) : iso(addDays(now, i === 0 ? -3 : 10 + i * 9)), description: 'Scope: design, civil, electrical, furniture and handover as per approved proposal.', createdAt: ago(55 - i * 5), createdBy: 'u3',
  }));

  // ---- Tasks (32) ----
  const TITLES = ['Site measurement & survey', 'Prepare 3D layout options', 'Electrical load calculation', 'Vendor quotes for false ceiling', 'Client sign-off on material board', 'Procure workstation modules', 'Painting – first coat', 'Install LED panels', 'Snag list walkthrough', 'Handover documentation', 'Fire safety compliance check', 'Flooring vendor coordination', 'Weekly progress photos', 'AC ducting drawings', 'Reception desk fabrication', 'Glass partition installation'];
  const tStatus = ['todo', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo', 'in_progress', 'in_progress', 'in_progress', 'in_progress', 'in_progress', 'in_progress', 'in_progress', 'in_progress', 'in_progress', 'in_review', 'in_review', 'in_review', 'in_review', 'in_review', 'done', 'done', 'done', 'done', 'done', 'done', 'done', 'done'];
  const tasks = tStatus.map((status, i) => {
    const project = projects[i % 7]; const assigneeId = i % 5 === 4 ? pick(['u4', 'u5', 'u6']) : pick(['u7', 'u8']);
    const overdue = status !== 'done' && i % 4 === 0;
    const deadline = overdue ? ago(1 + (i % 3), 300) : i % 6 === 1 ? inMin(300) : iso(addDays(now, 2 + (i % 9)));
    const completedAt = status === 'done' ? (i % 3 === 0 ? iso(addDays(new Date(deadline), 1)) : ago(2 + (i % 5))) : status === 'in_review' ? ago(0, 100 + i * 15) : null;
    const updates = [{ id: id('up'), type: 'comment', text: 'Please prioritise this before the client walkthrough.', at: ago(3), by: project.managerId }];
    if (status !== 'todo') updates.push({ id: id('up'), type: 'update', text: pick(['Started work on site today.', 'Vendor confirmed delivery for Thursday.', '60% done, photos attached in group.', 'Waiting for client confirmation on colour.']), at: ago(1, 200), by: assigneeId });
    if (status === 'in_review') updates.push({ id: id('up'), type: 'update', text: 'Work completed, ready for review.', at: completedAt, by: assigneeId });
    if (status === 'in_progress' && i === 11) updates.push({ id: id('up'), type: 'review', text: 'Sent back: alignment of panels is off near the window side.', at: ago(0, 400), by: project.managerId });
    return { id: `t${i + 1}`, companyId: CO, projectId: project.id, title: TITLES[i % TITLES.length] + (i >= 16 ? ` – phase ${1 + Math.floor(i / 16)}` : ''), description: 'As per approved drawings and BOQ.', assigneeId, reporterId: project.managerId, reviewerId: project.managerId,
      deadline, priority: overdue ? 'high' : pick(['low', 'medium', 'high', 'urgent']), status, reviewStatus: status === 'in_review' ? (i === 23 ? 'pending' : 'pending') : status === 'done' ? 'approved' : i === 11 ? 'sent_back' : 'none',
      completedAt, isChangeRequest: i === 30, updates, createdAt: ago(10 + (i % 12)), createdBy: project.managerId };
  });

  // ---- Meetings (10) ----
  const meetings = [
    { title: 'Requirement discussion – ' + leads[13].company, leadId: leads[13].id, start: inMin(75), dur: 45, attendeeIds: ['u4', 'u2'], organizerId: 'u4', mode: 'call' },
    { title: 'Design presentation – ' + clients[0].company, clientId: 'c1', projectId: 'p1', start: inMin(240), dur: 60, attendeeIds: ['u8', 'u3'], organizerId: 'u3', mode: 'in_person' },
    { title: 'Weekly delivery review', projectId: 'p2', start: inMin(420), dur: 30, attendeeIds: ['u3', 'u7', 'u8'], organizerId: 'u3', mode: 'online' },
    { title: 'Proposal walkthrough – ' + leads[20].company, leadId: leads[20].id, start: dayAt(1, 11), dur: 60, attendeeIds: ['u5', 'u2'], organizerId: 'u5', mode: 'in_person' },
    { title: 'Negotiation call – ' + leads[27].company, leadId: leads[27].id, start: dayAt(1, 15, 30), dur: 30, attendeeIds: ['u6', 'u2', 'u1'], organizerId: 'u2', mode: 'call' },
    { title: 'Kick-off – ' + clients[4].company, clientId: 'c5', projectId: 'p5', start: dayAt(3, 10), dur: 90, attendeeIds: ['u3', 'u7', 'u8', 'u5'], organizerId: 'u3', mode: 'in_person' },
    { title: 'Site handover – ' + clients[7].company, clientId: 'c8', projectId: 'p8', start: dayAt(-2, 16), dur: 60, attendeeIds: ['u3', 'u7'], organizerId: 'u3', mode: 'in_person', status: 'completed', notes: 'Handover done. Client requested two small changes in pantry area.' },
    { title: 'Sales pipeline review', start: dayAt(-1, 9, 30), dur: 45, attendeeIds: ['u1', 'u2', 'u4', 'u5', 'u6'], organizerId: 'u2', mode: 'online', status: 'completed', notes: 'Focus on closing negotiation-stage leads this month.' },
    { title: 'Intro meeting – ' + leads[16].company, leadId: leads[16].id, start: dayAt(-3, 12), dur: 45, attendeeIds: ['u4'], organizerId: 'u4', mode: 'in_person', status: 'completed', notes: 'Client wants a modular, phased plan.' },
    { title: 'Monthly ops sync', start: dayAt(7, 10), dur: 60, attendeeIds: ['u1', 'u2', 'u3'], organizerId: 'u1', mode: 'in_person' },
  ].map((m, i) => ({ id: `m${i + 1}`, companyId: CO, status: 'scheduled', notes: '', leadId: null, clientId: null, projectId: null, reminderMinutes: 30, location: m.mode === 'in_person' ? pick(PLACES).address : '', actionItems: i === 6 ? [{ id: id('ai'), text: 'Fix pantry cabinet alignment', done: false, taskId: null }, { id: id('ai'), text: 'Share warranty cards for AC units', done: false, taskId: null }] : i === 8 ? [{ id: id('ai'), text: 'Send phased proposal draft', done: true, taskId: null }] : [], createdAt: ago(8), ...m, end: iso(addMinutes(new Date(m.start), m.dur)) }));

  // ---- Visits (16) with real Pune coordinates ----
  const V = (o) => ({ id: id('v'), companyId: CO, assignedBy: 'u2', checkIn: null, checkOut: null, syncStatus: 'synced', createdAt: ago(2), ...o });
  const P = (i) => PLACES[i % PLACES.length];
  const visits = [
    // Sneha today: completed verified, arrived, planned
    V({ employeeId: 'u4', leadId: leads[13].id, purpose: 'Site survey & measurements', ...P(3), scheduledAt: inMin(-200), status: 'completed', checkIn: { at: inMin(-195), lat: P(3).lat + 0.0003, lng: P(3).lng - 0.0002, accuracy: 12, distanceM: 40, verified: true }, checkOut: { at: inMin(-140), note: 'Measured ground floor, client wants glass partitions. Photos shared.', photoUrl: null, durationMin: 55 } }),
    V({ employeeId: 'u4', clientId: 'c2', purpose: 'Material board approval', ...P(2), scheduledAt: inMin(-35), status: 'arrived', checkIn: { at: inMin(-25), lat: P(2).lat - 0.0002, lng: P(2).lng + 0.0004, accuracy: 9, distanceM: 50, verified: true } }),
    V({ employeeId: 'u4', leadId: leads[22].id, purpose: 'Proposal discussion with founder', ...P(9), scheduledAt: inMin(110), status: 'planned' }),
    // Karan today: completed but late + outside radius; planned but not started (overdue)
    V({ employeeId: 'u5', leadId: leads[19].id, purpose: 'First meeting at clinic', ...P(0), scheduledAt: inMin(-260), status: 'completed', checkIn: { at: inMin(-215), lat: P(0).lat + 0.0035, lng: P(0).lng + 0.001, accuracy: 25, distanceM: 405, verified: false }, checkOut: { at: inMin(-170), note: 'Parked far due to no-entry lane. Met doctor, needs quote by Friday.', photoUrl: null, durationMin: 45 } }),
    V({ employeeId: 'u5', clientId: 'c4', purpose: 'Snag list review with client', ...P(5), scheduledAt: inMin(-45), status: 'planned' }),
    // Arjun today: upcoming
    V({ employeeId: 'u6', leadId: leads[28].id, purpose: 'Negotiation meeting', ...P(4), scheduledAt: inMin(60), status: 'planned' }),
    V({ employeeId: 'u6', leadId: leads[30].id, purpose: 'Deliver printed proposal', ...P(8), scheduledAt: inMin(180), status: 'planned' }),
    // Yesterday
    V({ employeeId: 'u4', clientId: 'c1', purpose: 'Weekly client check-in', ...P(1), scheduledAt: dayAt(-1, 10, 30), status: 'completed', checkIn: { at: dayAt(-1, 10, 35), lat: P(1).lat, lng: P(1).lng, accuracy: 8, distanceM: 15, verified: true }, checkOut: { at: dayAt(-1, 11, 20), note: 'All good, client happy with progress.', photoUrl: null, durationMin: 45 } }),
    V({ employeeId: 'u5', leadId: leads[24].id, purpose: 'Site visit', ...P(6), scheduledAt: dayAt(-1, 12), status: 'completed', checkIn: { at: dayAt(-1, 12, 5), lat: P(6).lat, lng: P(6).lng, accuracy: 10, distanceM: 30, verified: true }, checkOut: { at: dayAt(-1, 12, 50), note: 'Shared budget range, follow up next week.', photoUrl: null, durationMin: 45 } }),
    V({ employeeId: 'u6', leadId: leads[26].id, purpose: 'Showroom measurement', ...P(7), scheduledAt: dayAt(-1, 15), status: 'missed' }),
    V({ employeeId: 'u6', clientId: 'c6', purpose: 'Collect signed work order', ...P(10), scheduledAt: dayAt(-1, 17), status: 'completed', checkIn: { at: dayAt(-1, 17, 10), lat: P(10).lat, lng: P(10).lng, accuracy: 14, distanceM: 60, verified: true }, checkOut: { at: dayAt(-1, 17, 30), note: 'Collected.', photoUrl: null, durationMin: 20 } }),
    V({ employeeId: 'u4', leadId: leads[17].id, purpose: 'Requirement discussion', ...P(11), scheduledAt: dayAt(-2, 11), status: 'completed', checkIn: { at: dayAt(-2, 11, 2), lat: P(11).lat, lng: P(11).lng, accuracy: 10, distanceM: 20, verified: true }, checkOut: { at: dayAt(-2, 12, 10), note: 'Detailed brief taken.', photoUrl: null, durationMin: 68 } }),
    // Tomorrow
    V({ employeeId: 'u4', leadId: leads[14].id, purpose: 'Site survey', ...P(5), scheduledAt: dayAt(1, 10), status: 'planned' }),
    V({ employeeId: 'u5', clientId: 'c3', purpose: 'Progress walkthrough', ...P(8), scheduledAt: dayAt(1, 11, 30), status: 'planned' }),
    V({ employeeId: 'u6', leadId: leads[31].id, purpose: 'Final negotiation', ...P(2), scheduledAt: dayAt(1, 14), status: 'planned' }),
    V({ employeeId: 'u7', clientId: 'c1', purpose: 'Site inspection – electrical', ...P(1), scheduledAt: dayAt(1, 9, 30), status: 'planned', assignedBy: 'u3' }),
  ].map((v) => { const { name, ...rest } = v; return { ...rest, placeName: name }; });
  visits.forEach((v) => { const lead = v.leadId && leads.find((l) => l.id === v.leadId); if (lead && v.status === 'completed') lead.interactions.push({ id: id('int'), type: 'visit', summary: `Field visit: ${v.purpose} — ${v.checkOut?.note || ''}`, at: v.checkOut?.at || v.scheduledAt, by: v.employeeId, meta: { visitId: v.id } }); });

  // ---- Active shift for Sneha with pings along Kothrud -> Baner ----
  const shiftStart = addMinutes(now, -210);
  const shifts = [
    { id: 's1', companyId: CO, userId: 'u4', startedAt: iso(shiftStart), endedAt: null, status: 'active', pingCount: 0 },
    { id: 's0', companyId: CO, userId: 'u5', startedAt: dayAt(-1, 9, 15), endedAt: dayAt(-1, 18, 5), status: 'ended', pingCount: 98 },
  ];
  const A = PLACES[3], B = PLACES[2];
  const pings = Array.from({ length: 42 }, (_, i) => { const t = i / 41; const wob = Math.sin(i * 1.3) * 0.0012; return { id: `lp${i + 1}`, companyId: CO, userId: 'u4', shiftId: 's1', lat: A.lat + (B.lat - A.lat) * t + wob, lng: A.lng + (B.lng - A.lng) * t + wob * 0.6, accuracy: 8 + Math.round(r() * 20), at: iso(addMinutes(shiftStart, i * 5)) }; });
  shifts[0].pingCount = pings.length;
  const yPings = Array.from({ length: 30 }, (_, i) => { const t = i / 29; const S = PLACES[6], E = PLACES[10]; return { id: `lpy${i + 1}`, companyId: CO, userId: 'u5', shiftId: 's0', lat: S.lat + (E.lat - S.lat) * t, lng: S.lng + (E.lng - S.lng) * t + Math.cos(i) * 0.001, accuracy: 10, at: iso(addMinutes(new Date(shifts[1].startedAt), 20 + i * 15)) }; });

  // ---- Notifications & activity ----
  const N = (userId, type, title, body, link, minsAgo, read = false) => ({ id: id('ntf'), companyId: CO, userId, type, title, body, link, read, channel: 'in_app', createdAt: inMin(-minsAgo) });
  const notifications = [
    ...['u1', 'u2', 'u3'].map((u) => N(u, 'enquiry', 'New website enquiry', `${leads[0].name} (${leads[0].company}) enquired via Main website`, '/enquiries', 30)),
    ...['u1', 'u2', 'u3'].map((u) => N(u, 'enquiry', 'Duplicate enquiry attached', `${dupLead.name} enquired again — attached to existing lead`, `/leads/${dupLead.id}`, 95)),
    N('u2', 'proposal', 'Proposal approval requested', `${leads[19].name} — ${leads[19].company}`, `/leads/${leads[19].id}`, 220),
    N('u2', 'visit', 'Check-in outside radius', `Karan Mehta checked in 405 m from the assigned location`, `/visits/${visits[3].id}`, 215),
    N('u3', 'task', 'Work submitted for review', `${tasks[19].title} by ${users.find((u) => u.id === tasks[19].assigneeId).name}`, `/tasks?open=${tasks[19].id}`, 130),
    N('u4', 'lead', 'Lead assigned to you', `${leads[13].name} (${leads[13].company})`, `/leads/${leads[13].id}`, 400, true),
    N('u5', 'task', 'Task assigned: ' + tasks[4].title, projects[4].name, `/tasks?open=${tasks[4].id}`, 500, true),
    N('u7', 'task', 'Task sent back', tasks[11].title, `/tasks?open=${tasks[11].id}`, 400),
    N('u6', 'visit', 'Visit assigned', `${visits[5].purpose} at ${visits[5].placeName}`, `/visits/${visits[5].id}`, 700, true),
    N('u1', 'report', 'Weekly summary ready', 'Pipeline grew by 6 leads this week', '/reports', 1500, true),
  ];
  const ACT = (actorId, action, entityType, entityId, entityName, minsAgo, meta = {}) => ({ id: id('act'), companyId: CO, actorId, actorName: users.find((u) => u.id === actorId)?.name || 'Website', action, entityType, entityId, entityName, meta, at: inMin(-minsAgo) });
  const activities = [
    ACT(null, 'enquiry.received', 'lead', leads[0].id, leads[0].name, 30, { websiteId: 'w1' }),
    ACT(null, 'enquiry.duplicate_attached', 'lead', dupLead.id, dupLead.name, 95),
    ACT('u4', 'visit.checked_out', 'visit', visits[0].id, visits[0].purpose, 140),
    ACT('u5', 'visit.checked_in', 'visit', visits[3].id, visits[3].purpose, 215, { verified: false, distanceM: 405 }),
    ACT('u5', 'lead.proposal_requested', 'lead', leads[19].id, leads[19].name, 220),
    ACT('u7', 'task.completed', 'task', tasks[19].id, tasks[19].title, 130),
    ACT('u3', 'task.sent_back', 'task', tasks[11].id, tasks[11].title, 400),
    ACT('u2', 'lead.assigned', 'lead', leads[13].id, leads[13].name, 400, { assigneeId: 'u4' }),
    ACT('u2', 'visit.created', 'visit', visits[5].id, visits[5].purpose, 700),
    ACT('u4', 'shift.started', 'shift', 's1', 'Shift tracking', 210),
    ACT('u3', 'project.created', 'project', projects[4].id, projects[4].name, 2000),
    ACT('u2', 'lead.stage_changed', 'lead', leads[27].id, leads[27].name, 2600, { from: 'proposal', to: 'negotiation' }),
    ACT('u6', 'lead.won', 'lead', leads[32].id, leads[32].name, 4000),
    ACT('u1', 'settings.updated', 'settings', 'settings', 'Company settings', 6000),
    ACT('u1', 'user.created', 'user', 'u8', users[7].name, 9000),
  ];

  // ---- Permissions matrix (owner always full) ----
  return {
    version: SEED_VERSION, seededAt: iso(now), companies: [company], users, websites, leads, enquiries, submissions, clients, projects, tasks, meetings, visits, shifts, pings: [...pings, ...yPings], notifications, activities,
    workspaceConfig: { [CO]: { settings: { ...DEFAULT_SETTINGS, assignment: { mode: 'manual', userIds: ['u4', 'u5', 'u6'], cursor: 0 } }, permissions: defaultPermissions() } },
    passwords: Object.fromEntries(users.map((u) => [u.id, 'password123'])),
  };
}
