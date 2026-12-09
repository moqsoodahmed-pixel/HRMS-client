import { useState, useEffect, useCallback, useLayoutEffect, useRef, Fragment } from 'react';
import {
  Plus, RefreshCw, Eye, Download, FileText, X, User, Search,
  ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Save, Zap, AlertCircle, CheckCircle2,
  Trash2, Edit2, RotateCcw, Send, XCircle, RotateCw, Mail, Lock, FileCode2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { appointmentLetterAPI, employeeAPI, documentTemplateAPI, organizationAPI } from '../api/axios';
import { PageHeader, EmptyState, LoadingBlock, Modal } from '../components/ui';
import { LETTERHEAD_HEADER, LETTERHEAD_FOOTER } from '../assets/letterheadImages';

// ── Designation options + role-specific default duties ─────────────────────
// Kept in sync with ROLES / ROLE_DUTIES in HRMS-server/utils/generate_appointment.py
const DESIGNATIONS = [
  'Sales Executive',
  'Business Development (BD) Executive',
  'Digital Marketing Executive',
  'HR Executive',
  'Operations Executive',
  'Accounts Executive',
  'Project Head',
  'CTO',
  'Developer',
  'Full Stack Trainee',
  'Backend Trainee',
  'Admin Manager',
  'COO',
  'Director',
  'Founder & CEO',
];

// ── Date helpers ──────────────────────────────────────────────────────────────
// Convert yyyy-mm-dd (date input value) → "15 August 2026" for the letter
function fmtDate(val) {
  if (!val) return '';
  const d = new Date(val + 'T00:00:00');
  if (isNaN(d)) return val;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}
// Convert "15 August 2026" or "2026-08-15" → yyyy-mm-dd in LOCAL timezone (avoids UTC -1 day shift)
function dateToInput(str) {
  if (!str) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(str).trim())) return String(str).trim();
  const d = new Date(str);
  if (isNaN(d)) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

// ── Number to words ───────────────────────────────────────────────────────────
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen',
  'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function _belowHundred(n) {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
}
function numberToWords(num) {
  const n = parseInt(num, 10);
  if (!n || isNaN(n) || n <= 0) return '';
  if (n >= 10000000) return _belowHundred(Math.floor(n / 10000000)) + ' Crore ' + numberToWords(n % 10000000);
  if (n >= 100000) return _belowHundred(Math.floor(n / 100000)) + ' Lakh ' + numberToWords(n % 100000);
  if (n >= 1000) return _belowHundred(Math.floor(n / 1000)) + ' Thousand ' + numberToWords(n % 1000);
  if (n >= 100) return ONES[Math.floor(n / 100)] + ' Hundred ' + numberToWords(n % 100);
  return _belowHundred(n);
}

const ROLE_DUTIES = {
  'Sales Executive': [
    'Identifying and approaching potential clients to generate new business opportunities.',
    'Managing the complete sales cycle from prospecting to closure.',
    'Maintaining and growing relationships with existing clients.',
    'Achieving monthly and quarterly sales targets as communicated by management.',
    'Preparing and presenting proposals, quotations and product/service demonstrations.',
    'Coordinating with internal teams to ensure timely delivery and client satisfaction.',
    'Maintaining accurate records of sales activities, leads and client interactions.',
    'Reporting sales progress and pipeline updates to the reporting manager.',
    'Gathering market intelligence and providing feedback on competitive landscape.',
    'Participating in marketing events, trade shows and client meetings as required.',
    'Performing other reasonable duties and responsibilities assigned by the Company from time to time.',
  ],
  'Business Development (BD) Executive': [
    'Identifying, evaluating and pursuing new business opportunities and strategic partnerships.',
    'Developing and maintaining a robust pipeline of qualified business prospects.',
    'Conducting market research to identify trends, opportunities and competitive positioning.',
    'Preparing business proposals, presentations and partnership agreements.',
    'Building and maintaining long-term relationships with clients, partners and stakeholders.',
    'Tracking and reporting on business development activities, conversions and revenue targets.',
    'Collaborating with product, marketing and operations teams on go-to-market strategies.',
    'Participating in industry events, networking activities and client meetings.',
    'Performing other reasonable duties and responsibilities assigned by the Company from time to time.',
  ],
  'Digital Marketing Executive': [
    "Planning, executing and monitoring digital marketing campaigns across social media, search and email channels.",
    "Creating, scheduling and publishing content across the Company's digital platforms.",
    'Managing paid advertising campaigns and optimising budget allocation for performance.',
    'Monitoring website and campaign analytics and preparing performance reports.',
    'Conducting keyword research, on-page and off-page SEO activities to improve organic visibility.',
    'Coordinating with designers, content writers and vendors for marketing collateral.',
    "Managing the Company's social media presence and engagement with followers.",
    'Tracking industry trends, competitor activity and emerging digital marketing tools.',
    'Supporting lead-generation initiatives and coordinating with the sales team on qualified leads.',
    'Performing other reasonable duties and responsibilities assigned by the Company from time to time.',
  ],
  'HR Executive': [
    'Assisting in end-to-end recruitment activities including job postings, screening and scheduling.',
    'Maintaining employee records, HR databases and documentation accurately.',
    'Supporting onboarding and offboarding processes for employees.',
    'Assisting with payroll processing, leave management and attendance tracking.',
    'Coordinating training programmes and employee development activities.',
    'Handling employee queries related to HR policies, benefits and procedures.',
    'Supporting performance review processes and appraisal documentation.',
    'Ensuring compliance with applicable labour laws and company HR policies.',
    'Performing other reasonable duties and responsibilities assigned by the Company from time to time.',
  ],
  'Operations Executive': [
    'Supporting day-to-day operational activities to ensure smooth functioning of business processes.',
    'Monitoring workflows, timelines and resource allocation across ongoing operations.',
    'Coordinating with internal departments and external vendors to resolve operational issues.',
    'Maintaining operational records, reports, dashboards and documentation.',
    'Identifying process inefficiencies and supporting implementation of process improvements.',
    'Ensuring adherence to Company policies, quality standards and compliance requirements.',
    'Assisting with procurement, inventory and logistics coordination as applicable.',
    'Escalating operational risks and issues to management in a timely manner.',
    'Performing other reasonable duties and responsibilities assigned by the Company from time to time.',
  ],
  'Accounts Executive': [
    'Maintaining day-to-day books of accounts, ledgers and financial records accurately.',
    'Processing invoices, payments, receipts and reconciliations in a timely manner.',
    'Assisting with GST, TDS and other statutory filings and compliance requirements.',
    'Supporting payroll processing and employee reimbursement verification.',
    'Preparing financial reports, MIS statements and account summaries for management review.',
    'Coordinating with auditors, banks and vendors on financial and accounting matters.',
    'Monitoring accounts receivable/payable and following up on outstanding dues.',
    'Performing other reasonable duties and responsibilities assigned by the Company from time to time.',
  ],
  'Project Head': [
    'Leading and managing assigned projects from initiation through delivery, ensuring timelines, scope and quality targets are met.',
    'Defining project plans, milestones, resource requirements and success criteria in coordination with stakeholders.',
    'Coordinating cross-functional teams including developers, designers, QA and operations to deliver project objectives.',
    'Monitoring project progress, identifying risks and implementing mitigation strategies proactively.',
    'Conducting regular project review meetings and providing status updates to senior management.',
    'Managing client communication, expectation setting and escalation handling for assigned projects.',
    'Ensuring adherence to Company processes, coding standards, documentation and quality benchmarks.',
    'Supporting recruitment, onboarding and performance evaluation of project team members.',
    'Driving continuous improvement in delivery processes, tools and team capabilities.',
    'Maintaining project documentation, budgets, change logs and post-project reviews.',
    'Performing other reasonable duties and responsibilities assigned by the Company from time to time.',
  ],
  'CTO': [
    "Defining and driving the Company's technology vision, architecture strategy and engineering roadmap.",
    'Leading, mentoring and scaling the engineering team across all technical disciplines.',
    'Making key technology decisions including stack selection, infrastructure, security and scalability.',
    'Overseeing the design, development, deployment and maintenance of all Company products and platforms.',
    'Collaborating with the founding team and business stakeholders on product strategy and technical feasibility.',
    'Establishing and enforcing engineering best practices, code quality standards and DevOps processes.',
    'Managing technology budgets, vendor relationships and third-party integrations.',
    'Ensuring security, data protection and compliance across all technical systems.',
    'Representing the Company in technical discussions with clients, investors and partners.',
    'Performing other reasonable duties and responsibilities assigned by the Company from time to time.',
  ],
  'Developer': [
    'Designing, developing and maintaining software applications in accordance with technical specifications.',
    'Writing clean, efficient, well-documented and testable code following Company engineering standards.',
    'Participating in code reviews, technical discussions and sprint planning sessions.',
    'Collaborating with product managers, designers and QA to deliver high-quality features on schedule.',
    'Debugging, troubleshooting and resolving software defects and performance issues.',
    'Contributing to technical documentation, API references and system architecture notes.',
    'Integrating third-party services, APIs and libraries as required.',
    'Participating in deployment, monitoring and incident response activities.',
    'Performing other reasonable duties and responsibilities assigned by the Company from time to time.',
  ],
  'Full Stack Trainee': [
    'Assisting in the development of frontend and backend features under the guidance of senior developers.',
    'Learning and applying best practices in web development, code structure and version control.',
    'Participating in code reviews, daily stand-ups and sprint activities.',
    'Working on assigned tasks and bug fixes across the application stack.',
    'Writing and maintaining unit tests and documentation for developed components.',
    'Performing other reasonable duties and responsibilities assigned by the Company from time to time.',
  ],
  'Backend Trainee': [
    'Assisting in the development and maintenance of backend services, APIs and databases.',
    'Learning server-side programming, RESTful API design and database management under mentorship.',
    'Participating in code reviews and technical discussions with the engineering team.',
    'Writing clean, documented code and unit tests for assigned backend modules.',
    'Debugging and resolving backend issues as directed by senior engineers.',
    'Performing other reasonable duties and responsibilities assigned by the Company from time to time.',
  ],
  'Admin Manager': [
    'Overseeing day-to-day administrative operations and ensuring smooth office functioning.',
    'Managing office supplies, vendor relationships, facilities and administrative budgets.',
    'Coordinating travel, accommodation and logistics for Company personnel.',
    'Maintaining Company records, contracts, documentation and filing systems.',
    'Supporting HR and finance teams with administrative and compliance activities.',
    'Managing internal events, meetings and team activities.',
    'Implementing and improving administrative processes and policies.',
    'Performing other reasonable duties and responsibilities assigned by the Company from time to time.',
  ],
  'COO': [
    "Overseeing day-to-day business operations across all departments and functions.",
    "Translating the Company's strategic vision into operational plans and execution roadmaps.",
    'Managing cross-functional teams and ensuring alignment between business units.',
    'Driving operational efficiency, process improvement and cost optimisation.',
    'Monitoring business KPIs, preparing management reports and presenting to the board.',
    'Overseeing HR, finance, technology and client delivery functions.',
    'Managing key vendor, partner and client relationships at the operational level.',
    'Ensuring regulatory compliance, risk management and governance across operations.',
    'Performing other reasonable duties and responsibilities assigned by the Company from time to time.',
  ],
  'Director': [
    'Providing strategic leadership and direction for the assigned function or business unit.',
    'Setting departmental goals, KPIs and performance benchmarks aligned with Company objectives.',
    'Leading, mentoring and developing senior team members within the function.',
    'Collaborating with the leadership team on company-wide strategy, planning and execution.',
    'Managing key stakeholder relationships including clients, partners, investors and regulators.',
    'Overseeing budgets, resource allocation and operational plans for the function.',
    'Driving innovation, growth and continuous improvement within the assigned domain.',
    'Performing other reasonable duties and responsibilities assigned by the Company from time to time.',
  ],
  'Founder & CEO': [
    'Setting the overall vision, mission and strategic direction of the Company.',
    'Leading and inspiring all teams to execute on Company goals and deliver results.',
    'Building and managing relationships with investors, clients, partners and key stakeholders.',
    'Overseeing all business functions including product, technology, sales, HR and finance.',
    'Making key decisions on company strategy, product direction, hiring and resource allocation.',
    'Representing the Company in public forums, media, industry events and investor meetings.',
    'Driving fundraising, business development and partnership initiatives.',
    'Ensuring corporate governance, compliance and ethical standards across the organisation.',
    'Performing other reasonable duties and responsibilities as required by the role.',
  ],
};

const DEFAULT_DUTIES = ROLE_DUTIES['Sales Executive'];

function getDutiesForDesignation(designation) {
  if (!designation) return DEFAULT_DUTIES;
  const d = designation.toLowerCase();
  for (const [role, duties] of Object.entries(ROLE_DUTIES)) {
    if (d.includes(role.toLowerCase())) return duties;
  }
  return DEFAULT_DUTIES;
}

// ── A4 page geometry — derived from the real letterhead PNG aspect ratios ──
// header.png 1656x270 (ratio 6.133), footer.png 1656x380 (ratio 4.358), same
// values the PDF generator computes from the image files at runtime.
const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const HDR_ASPECT = 4.9922;
const FTR_ASPECT = 4.0831;
const HDR_H_MM = A4_WIDTH_MM / HDR_ASPECT;   // ~34.24mm
const FTR_H_MM = A4_WIDTH_MM / FTR_ASPECT;   // ~48.19mm
const SAFETY_GAP_MM = 5.64;                  // ~16pt, matches server SAFETY_GAP
const MARGIN_MM = 19.4;                      // ~55pt, matches server ML/MR
const BODY_USABLE_H_MM = A4_HEIGHT_MM - HDR_H_MM - FTR_H_MM - 2 * SAFETY_GAP_MM;

const bodyStyle = {
  fontSize: '9.5pt',
  lineHeight: '1.52',
  color: '#1a1a1a',
  wordWrap: 'break-word',
  overflowWrap: 'anywhere',
};

const ph = (v, label) => v
  ? <span>{v}</span>
  : <span className="text-red-400 italic text-[10px]">{'<<'}{label}{'>>'}</span>;

function Section({ n, title, children }) {
  return (
    <div style={{ marginBottom: '3mm' }}>
      <p style={{ fontWeight: 'bold', marginBottom: '1mm', ...bodyStyle }}>{n}. {title}</p>
      <p style={{ textAlign: 'justify', ...bodyStyle }}>{children}</p>
    </div>
  );
}

// SectionNB — same as Section but marked to force a page break before it
// if it won't fit on the current page (mirrors sec_nb / KeepTogether in PDF).
function SectionNB({ n, title, children }) {
  return (
    <div data-page-break-before="true" style={{ marginBottom: '3mm' }}>
      <p style={{ fontWeight: 'bold', marginBottom: '1mm', ...bodyStyle }}>{n}. {title}</p>
      <p style={{ textAlign: 'justify', ...bodyStyle }}>{children}</p>
    </div>
  );
}

// Builds the body as a flat list of atomic, independently-measurable blocks —
// mirrors the PDF's flowable story so pagination logic can pack them the
// same way ReportLab packs Paragraph/KeepTogether flowables into frames.
function buildBlocks(f) {
  // Preserve the user's exact order/wording; only drop blank/whitespace-only
  // rows (e.g. an unfinished "+ Add Duty" entry) so they don't render as
  // empty, misaligned bullets — mirrors get_duties_for_role() server-side.
  const rawDuties = f.duties?.length > 0 ? f.duties : getDutiesForDesignation(f.designation);
  const duties = rawDuties.map(d => (d || '').trim()).filter(Boolean);
  const comp = f.compensation;
  const cwords = f.compensationWords;
  const co = f.registeredCompanyName || 'DutyLaunch Solutions Private Limited';
  const blocks = [];
  let k = 0;
  const push = (node) => blocks.push({ id: `b${k++}`, node });
  // Sections always number 1..N with no gaps, whether or not the optional
  // incentive section is included — mirrors next_n() server-side.
  let secN = 0;
  const nextN = () => ++secN;

  push(<div style={{ textAlign: 'center', fontWeight: 'bold', fontSize: '11pt', marginTop: '5.6mm', marginBottom: '10mm', ...bodyStyle }}>APPOINTMENT LETTER</div>);

  push(
    <div style={bodyStyle}>
      <p style={{ marginBottom: '4mm' }}><strong>Date:</strong> {ph(f.dateOfIssue, 'DD Month YYYY')}</p>
      <p style={{ marginBottom: '0', fontWeight: 'bold' }}>To,</p>
      <p style={{ marginBottom: '0' }}>{ph(f.employeeFullName, 'Employee Full Name')}</p>
      {f.employeeCode && <p style={{ marginBottom: '0' }}>{f.employeeCode}</p>}
      <p style={{ marginBottom: '4mm' }}>Subject: Appointment as {ph(f.designation, 'Designation')}</p>
      <p style={{ marginBottom: '4mm' }}>Dear {ph(f.employeeFirstName || f.employeeFullName, 'First Name')},</p>
    </div>
  );

  push(
    <p style={{ textAlign: 'justify', marginBottom: '4mm', ...bodyStyle }}>
      We are pleased to confirm your appointment with {co} (the "Company") as a{' '}
      {ph(f.designation, 'Designation')}. This Appointment Letter records the terms and
      conditions of your employment
      {f.offerLetterDate
        ? ` and supersedes the joining-date reference contained in the Offer Letter dated ${f.offerLetterDate} to the extent that the Offer Letter stated a joining date of ${f.offerLetterJoiningDate || f.joiningDate}.`
        : '.'
      }{' '}
      Your actual date of joining and commencement of employment is{' '}
      {ph(f.joiningDate, 'Joining Date')}.
    </p>
  );

  push(
    <Section n={nextN()} title="Appointment and Designation">
      You are appointed as {ph(f.designation, 'Designation')} with effect from{' '}
      {ph(f.joiningDate, 'Joining Date')}. You will report to the{' '}
      {ph(f.reportingManager, 'Reporting Manager')} designated by the Company from time to time.
      The Company may reasonably modify your reporting structure, responsibilities, projects, or
      allocation of work based on business requirements without changing your substantive
      designation or agreed compensation unless otherwise communicated in writing.
    </Section>
  );

  push(
    <Section n={nextN()} title="Date of Joining">
      Your date of joining is {ph(f.joiningDate, 'Joining Date')}. For employment, payroll,
      internal records and service purposes, {ph(f.joiningDate, 'Joining Date')} shall be treated
      as your commencement date with the Company.
    </Section>
  );

  push(
    <Section n={nextN()} title="Compensation">
      {comp ? (
        <>
          Your monthly compensation is <strong>₹{comp}/- (Rupees {cwords} Only)</strong>,
          inclusive of applicable Provident Fund (PF) and insurance contributions/benefits,
          wherever applicable under the Company's policies and statutory requirements. Any
          applicable statutory deductions or employer contributions will be dealt with in
          accordance with applicable law and the Company's payroll practices.
        </>
      ) : (
        <>Your monthly compensation will be as communicated in writing.</>
      )}
    </Section>
  );

  if (f.includeIncentive) {
    push(
      <Section n={nextN()} title="Performance-Based Incentive">
        In addition to the above compensation, you are eligible for a performance-based incentive
        of up to <strong>{f.incentivePercent || '15'}%</strong> of eligible revenue generated from
        technical products/services sold to clients and attributable to your efforts. The incentive
        is not guaranteed compensation and is subject to: (a) the revenue being attributable to
        your contribution; (b) successful receipt of the relevant client payment by the Company;
        (c) verification and approval of the revenue and incentive calculation by the Company; and
        (d) the applicable incentive policy and payment cycle. The Company reserves the right to
        determine eligibility and calculation methodology in accordance with its applicable policy.
      </Section>
    );
  }

  // Heading + intro line + first bullet are one atomic block (mirrors the
  // PDF's KeepTogether) so the heading can never be stranded at the bottom
  // of a page with its first bullet cut off / pushed into the footer gap.
  push(
    <div data-page-break-before="true" style={{ marginTop: '5mm', marginBottom: '3mm', ...bodyStyle }}>
      <p style={{ fontWeight: 'bold', marginBottom: '1mm' }}>{nextN()}. Key Duties and Responsibilities</p>
      <p style={{ marginBottom: '2mm' }}>Your responsibilities will include, but will not be limited to:</p>
      {duties.length > 0 && (
        <p style={{ paddingLeft: '5mm', marginBottom: '1.5mm', textIndent: '-5mm', textAlign: 'justify' }}>
          •&nbsp; {duties[0]}
        </p>
      )}
    </div>
  );
  duties.slice(1).forEach((d) => {
    push(
      <p style={{ paddingLeft: '5mm', marginBottom: '1.5mm', textIndent: '-5mm', textAlign: 'justify', ...bodyStyle }}>
        •&nbsp; {d}
      </p>
    );
  });

  push(
    <Section n={nextN()} title="Working Hours, Location and Work Requirements">
      You shall follow the working hours, attendance requirements, work location, remote/hybrid
      arrangements, meeting schedules and other operational requirements communicated by the
      Company from time to time. You are expected to remain reasonably available during agreed
      working hours and to attend client or internal meetings and project discussions as required
      for effective performance of your role.
    </Section>
  );

  push(
    <Section n={nextN()} title="Professional Conduct">
      You shall maintain professional conduct, discipline, integrity, honesty and respectful
      behaviour in all dealings with the Company, its directors, employees, clients, vendors and
      other stakeholders. You shall comply with reasonable instructions, policies, procedures,
      security requirements and professional standards of the Company.
    </Section>
  );

  push(
    <Section n={nextN()} title="Confidentiality and Non-Disclosure">
      During your employment, you may have access to confidential information relating to the
      Company, its clients, products, technology, source code, credentials, software architecture,
      business plans, pricing, proposals, contracts, documentation, customer information,
      financial information, marketing plans and other proprietary information. You shall keep
      such information strictly confidential and shall not disclose, copy, transfer, misuse or
      share it with any unauthorised person during or after employment.
    </Section>
  );

  push(
    <SectionNB n={nextN()} title="Intellectual Property and Work Product">
      All software, source code, scripts, documentation, designs, databases, technical solutions,
      processes, concepts, inventions, improvements, materials, configurations and other work
      product created, developed or substantially contributed to by you in the course of your
      employment or using Company resources shall belong to the Company, subject to applicable
      law and any separate written agreement.
    </SectionNB>
  );

  push(
    <Section n={nextN()} title="Company Systems, Data and Security">
      You shall use Company systems, accounts, repositories, devices, credentials, APIs, cloud
      services and other resources only for authorised business purposes. You must maintain
      appropriate password and access security and immediately report any suspected unauthorised
      access, data loss, security incident or compromise of credentials.
    </Section>
  );

  push(
    <Section n={nextN()} title="Client and Vendor Communication">
      Where you interact with clients or vendors on behalf of the Company, you shall communicate
      professionally and within the authority granted to you. You shall not make commitments,
      pricing assurances or other commercial commitments on behalf of the Company unless
      authorised to do so.
    </Section>
  );

  push(
    <Section n={nextN()} title="Conflict of Interest">
      You shall promptly disclose any actual or potential conflict of interest that may affect
      your responsibilities or the interests of the Company.
    </Section>
  );

  push(
    <Section n={nextN()} title="Outside Work and Competing Activities">
      During your employment, you shall not undertake outside work, consulting, freelancing or
      other professional activity that materially conflicts with your duties or creates a conflict
      of interest.
    </Section>
  );

  push(
    <Section n={nextN()} title="Company Property and Return of Assets">
      All Company property shall remain Company property. Upon request or cessation of employment,
      you shall promptly return or hand over all Company property and information.
    </Section>
  );

  push(
    <Section n={nextN()} title="Leave, Attendance and Company Policies">
      Leave, attendance, holidays, payroll procedures and other employment administration matters
      shall be governed by applicable law and the Company's policies as communicated from time
      to time.
    </Section>
  );

  push(
    <Section n={nextN()} title="Statutory Deductions and Benefits">
      Any statutory deductions, contributions or benefits applicable to your employment shall be
      administered in accordance with applicable law and the Company's payroll policies.
      {comp && ` The stated monthly compensation of ₹${comp}/- is inclusive of applicable PF and insurance components.`}
    </Section>
  );

  push(
    <SectionNB n={nextN()} title="Verification and Documentation">
      Your appointment is subject to submission and verification of documents and information
      reasonably required by the Company for employment, payroll, statutory and compliance
      purposes.
    </SectionNB>
  );

  push(
    <Section n={nextN()} title="Performance and Role Review">
      Your performance may be reviewed periodically based on responsibilities, project delivery,
      quality, timelines, client satisfaction, technical contribution, teamwork and other
      reasonable performance parameters applicable to your role.
    </Section>
  );

  push(
    <Section n={nextN()} title="Termination and Separation">
      Your employment may be terminated or may otherwise come to an end in accordance with
      applicable law and the Company's employment policies. On separation, you shall complete
      all reasonable handover requirements and comply with continuing confidentiality and
      intellectual-property obligations.
    </Section>
  );

  push(
    <Section n={nextN()} title="Continuing Obligations">
      Clauses concerning confidentiality, intellectual property, return of Company property and
      data/security obligations shall survive cessation of employment to the extent permitted by
      applicable law.
    </Section>
  );

  push(
    <Section n={nextN()} title="Amendments and Company Policies">
      The Company may introduce or amend reasonable policies, procedures and operational
      guidelines from time to time.
    </Section>
  );

  push(
    <Section n={nextN()} title="Governing Law and Jurisdiction">
      This Appointment Letter shall be governed by the laws applicable in India. Subject to
      applicable law, matters arising from this employment shall be subject to the jurisdiction
      of the competent courts/authorities in Bengaluru, Karnataka.
    </Section>
  );

  push(
    <Section n={nextN()} title="Acceptance">
      By signing below, you acknowledge that you have read, understood and accepted the terms
      of this Appointment Letter and confirm your joining with the Company with effect from{' '}
      {ph(f.joiningDate, 'Joining Date')}.
    </Section>
  );

  // Signature blocks — each kept as one atomic unit (mirrors the PDF's
  // per-party KeepTogether groups) so labels/underscores never split away
  // from the value above them, even when the value is very long.
  push(
    <div data-page-break-before="always" style={{ marginTop: '23mm', ...bodyStyle }}>
      <p style={{ fontWeight: 'bold' }}>For {co.toUpperCase()}</p>
      <p style={{ marginTop: '2mm' }}>Authorized Signatory</p>
      <p>Name: {ph(f.authorizedSignatoryName, 'Signatory Name')}</p>
      <p>Designation: {ph(f.authorizedSignatoryDesignation, 'Signatory Designation')}</p>
      <p style={{ marginTop: '8mm' }}>Signature: ______________________________</p>
      <p>Date: {ph(f.dateOfIssue, 'Date')}</p>
    </div>
  );

  push(
    <div style={{ marginTop: '89px', borderTop: '1px solid #ccc', paddingTop: '4mm', ...bodyStyle }}>
      <p style={{ fontWeight: 'bold' }}>EMPLOYEE ACKNOWLEDGEMENT AND ACCEPTANCE</p>
      <p style={{ marginTop: '2mm', textAlign: 'justify' }}>
        I, {ph(f.employeeFullName, 'Employee Name')}, acknowledge that I have received, read and
        understood this Appointment Letter and accept the terms and conditions of my employment
        with {co}.
      </p>
      <p style={{ marginTop: '4mm' }}>Employee Name: {ph(f.employeeFullName, 'Name')}</p>
      <p style={{ marginTop: '8mm' }}>Signature: ______________________________</p>
      <p>Date: {ph(f.dateOfIssue, 'Date')}</p>
    </div>
  );

  return blocks;
}

function LetterheadHeader() {
  return (
    <div style={{ width: '100%', height: `${HDR_H_MM}mm`, flexShrink: 0, overflow: 'hidden' }}>
      <img
        src={LETTERHEAD_HEADER}
        alt="letterhead header"
        style={{ width: '100%', height: '100%', objectFit: 'fill', display: 'block' }}
      />
    </div>
  );
}

function LetterheadFooter() {
  return (
    <div style={{ width: '100%', height: `${FTR_H_MM}mm`, flexShrink: 0, overflow: 'hidden' }}>
      <img
        src={LETTERHEAD_FOOTER}
        alt="letterhead footer"
        style={{ width: '100%', height: '100%', objectFit: 'fill', display: 'block' }}
      />
    </div>
  );
}

function A4Page({ children }) {
  return (
    <div
      className="bg-white shadow-xl flex-shrink-0"
      style={{
        width: `${A4_WIDTH_MM}mm`,
        height: `${A4_HEIGHT_MM}mm`,
        position: 'relative',
        fontFamily: 'Arial, Helvetica, sans-serif',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <LetterheadHeader />
      <div style={{
        margin: `0 ${MARGIN_MM}mm`,
        paddingTop: `${SAFETY_GAP_MM}mm`,
        paddingBottom: `${SAFETY_GAP_MM}mm`,
        height: `${BODY_USABLE_H_MM}mm`,
        overflow: 'visible',
      }}>
        {children}
      </div>
      <LetterheadFooter />
    </div>
  );
}

// Extracts the text of each visually-rendered line inside `el` using the
// Range API (the standard technique behind JS pagination polyfills like
// Paged.js) — lets us split a paragraph exactly where the browser itself
// would wrap it, instead of guessing word-by-word.
function splitElementIntoLines(el) {
  const range = document.createRange();
  range.selectNodeContents(el);
  const rects = Array.from(range.getClientRects()).filter(r => r.width > 0.5 && r.height > 0.5);
  if (rects.length <= 1) return null;
  const parts = [];
  for (const rect of rects) {
    const y = rect.top + rect.height / 2;
    if (!document.caretRangeFromPoint) return null;
    const startCaret = document.caretRangeFromPoint(rect.left + 0.5, y);
    const endCaret = document.caretRangeFromPoint(rect.right - 0.5, y);
    if (!startCaret || !endCaret) return null;
    const r = document.createRange();
    try {
      r.setStart(startCaret.startContainer, startCaret.startOffset);
      r.setEnd(endCaret.startContainer, endCaret.startOffset);
    } catch {
      return null;
    }
    parts.push(r.toString());
  }
  return parts;
}

// Trims a <p> element (already laid out inside the tester) down to however
// many of its lines fit above `limitBottom`, mutating it in place. Returns
// the remainder text (for the next page) or null if nothing needed cutting,
// or if the paragraph can't be usefully split (e.g. it's a single line).
function trimParagraphToFit(pEl, limitBottom) {
  if (pEl.getBoundingClientRect().bottom <= limitBottom + 0.5) return null;
  const lines = splitElementIntoLines(pEl);
  if (!lines || lines.length < 2) return null;
  const original = pEl.textContent;
  for (let n = lines.length - 1; n >= 1; n--) {
    pEl.textContent = lines.slice(0, n).join(' ');
    if (pEl.getBoundingClientRect().bottom <= limitBottom + 0.5) {
      return lines.slice(n).join(' ');
    }
  }
  pEl.textContent = original;
  return null; // not even one line fits — caller falls back to moving the whole thing
}

// Attempts to split an overflowing clone into a "fits on this page" part
// (mutated in place) and a "remainder" DOM node to retry on the next page —
// mirrors how ReportLab's Frame splits flowables (Paragraph by line,
// KeepTogether groups by sub-flowable) instead of forcing whole blocks to
// jump pages over a single overflowing line. Returns the remainder node, or
// null if the clone couldn't be split (caller should move it wholesale).
function trySplitClone(clone, limitBottom) {
  if (clone.tagName === 'P') {
    const remainderText = trimParagraphToFit(clone, limitBottom);
    if (remainderText == null) return null;
    const rem = document.createElement('p');
    rem.setAttribute('style', clone.getAttribute('style') || '');
    rem.textContent = remainderText;
    return rem;
  }

  const children = Array.from(clone.children);
  if (children.length < 2) return null;

  let fitCount = 0;
  for (const child of children) {
    if (child.getBoundingClientRect().bottom <= limitBottom + 0.5) fitCount++;
    else break;
  }
  // Even when NOTHING fully fits (fitCount === 0) — e.g. the very first
  // child (often a heading) misses the boundary by a hair — still attempt
  // to split that first overflowing child by line before giving up. Only a
  // genuine "not even one line fits" case falls through to moving the whole
  // block, which is handled below by the caller re-checking overflow.
  const overflowChild = children[fitCount];
  const laterSiblings = children.slice(fitCount + 1);
  const rem = document.createElement('div');
  rem.setAttribute('style', clone.getAttribute('style') || '');

  if (overflowChild && overflowChild.tagName === 'P') {
    const remainderText = trimParagraphToFit(overflowChild, limitBottom);
    if (remainderText != null) {
      const remP = document.createElement('p');
      remP.setAttribute('style', overflowChild.getAttribute('style') || '');
      remP.textContent = remainderText;
      rem.appendChild(remP);
      laterSiblings.forEach(s => rem.appendChild(s));
      return rem;
    }
  }
  if (fitCount === 0) return null; // nothing at all fits — move the whole block wholesale
  // Couldn't split the first overflowing child itself — defer it whole,
  // along with everything after it, to the next page.
  if (overflowChild) rem.appendChild(overflowChild);
  laterSiblings.forEach(s => rem.appendChild(s));
  return rem;
}

// ── A4 Live Preview ──────────────────────────────────────────────────────────
// Renders true, multi-page A4 previews: content is measured off-screen and
// packed into page-sized chunks the same way the PDF generator's ReportLab
// frames flow flowables — keeping the two renderers visually consistent.
function A4Preview({ f }) {
  const blocks = buildBlocks(f);
  const measureRefs = useRef({});
  const [pages, setPages] = useState(null);
  const pageBodyRefs = useRef([]);
  const pagesDomRef = useRef([[]]);

  useLayoutEffect(() => {
    // Pack by directly testing overflow against a bounded container sized
    // exactly like the real page body (same width/height/box model), then
    // — if something overflows — try to split it at a paragraph-line or
    // child-element boundary (mirroring ReportLab's Frame/Paragraph split)
    // instead of forcing the whole block to the next page. That keeps pages
    // as full as the PDF's real pagination would, instead of leaving large
    // blank gaps whenever one heading+body section doesn't fully fit.
    const PACKING_SAFETY_MM = 3; // small residual buffer for font-metric rounding
    const testerHeightMm = Math.max(BODY_USABLE_H_MM - PACKING_SAFETY_MM, 10);

    const tester = document.createElement('div');
    Object.assign(tester.style, {
      position: 'fixed', top: '0', left: '-99999px',
      visibility: 'hidden', pointerEvents: 'none',
      width: `${A4_WIDTH_MM - 2 * MARGIN_MM}mm`,
      height: `${testerHeightMm}mm`,
      overflow: 'hidden',
      fontFamily: 'Arial, Helvetica, sans-serif',
    });
    document.body.appendChild(tester);

    // Queue of DOM nodes still to be placed — starts as clones of the
    // original (measured) blocks, but split() can push remainder nodes back
    // onto the front to keep flowing across further pages.
    const queue = blocks.map(b => {
      const source = measureRefs.current[b.id];
      // `source` is the offscreen wrapper <div key=...> we render each block
      // into (needed so we have a ref) — clone its actual content, not the
      // wrapper itself, or every clone looks like a single-child node to the
      // splitter below.
      const content = source && source.firstElementChild;
      return content ? content.cloneNode(true) : null;
    }).filter(Boolean);

    const built = [];
    let current = [];
    let guard = 0;
    while (queue.length && guard++ < 5000) {
      const clone = queue.shift();
      const pbv = clone.dataset && clone.dataset.pageBreakBefore;
      if (pbv && current.length > 0) {
        if (pbv === 'always') {
          // Hard page break — always start a new page (mirrors PageBreak() in PDF)
          built.push(current);
          current = [];
          tester.innerHTML = '';
        } else if (pbv === 'true') {
          // Threshold break — only if less than 40mm remains (mirrors CondPageBreak/KeepTogether)
          tester.appendChild(clone);
          const spaceUsed = tester.scrollHeight;
          const thresholdPx = 40 * (96 / 25.4);
          if (spaceUsed > tester.clientHeight - thresholdPx) {
            tester.removeChild(clone);
            built.push(current);
            current = [];
            tester.innerHTML = '';
          } else {
            tester.removeChild(clone);
          }
        }
      }
      tester.appendChild(clone);
      const overflowed = tester.scrollHeight > tester.clientHeight + 1;
      if (overflowed && current.length > 0) {
        const limitBottom = tester.getBoundingClientRect().top + tester.clientHeight;
        const remainder = trySplitClone(clone, limitBottom);
        if (remainder && remainder.childNodes.length > 0) {
          // Part of `clone` stays (already trimmed in place); queue the rest.
          queue.unshift(remainder);
        } else if (remainder === null && clone.getBoundingClientRect().bottom > limitBottom + 0.5) {
          // Couldn't split at all — the whole thing moves to the next page.
          tester.removeChild(clone);
          built.push(current);
          current = [];
          tester.innerHTML = '';
          tester.appendChild(clone);
        }
      }
      current.push(clone);
    }
    if (current.length > 0) built.push(current);
    document.body.removeChild(tester);
    setPages(built.length > 0 ? built.map((_, i) => i) : [0]);
    // Stash the actual DOM node lists for the imperative-append effect below.
    pagesDomRef.current = built.length > 0 ? built : [[]];
  }, [JSON.stringify(f)]);

  useLayoutEffect(() => {
    // Populate each page's body with its packed DOM nodes imperatively —
    // the packer above works with cloned/split real DOM nodes (necessary to
    // use the Range API for line-accurate splitting), so we place them
    // directly rather than trying to serialize them back into JSX.
    const built = pagesDomRef.current;
    pageBodyRefs.current.forEach((el, i) => {
      if (!el) return;
      el.innerHTML = '';
      (built[i] || []).forEach(node => el.appendChild(node));
    });
  }, [pages]);

  return (
    <div className="flex flex-col items-center overflow-y-auto h-full bg-gray-300 py-4 px-2 gap-4">
      {/* Off-screen measurement pass — same width/typography as the real page body */}
      <div style={{ position: 'absolute', visibility: 'hidden', pointerEvents: 'none', top: 0, left: 0, width: `${A4_WIDTH_MM - 2 * MARGIN_MM}mm` }}>
        {blocks.map(b => (
          <div key={b.id} ref={el => { measureRefs.current[b.id] = el; }}>
            {b.node}
          </div>
        ))}
      </div>

      {(pages || []).map((pi) => (
        <A4Page key={pi}>
          <div ref={el => { pageBodyRefs.current[pi] = el; }} />
        </A4Page>
      ))}
    </div>
  );
}

// ── Editor ────────────────────────────────────────────────────────────────────
const EMPTY = {
  dateOfIssue: '', offerLetterDate: '', offerLetterJoiningDate: '',
  employeeCode: '', employeeFullName: '', employeeFirstName: '',
  designation: '', joiningDate: '', workLocation: '', reportingManager: 'management/person',
  compensation: '', compensationWords: '', incentivePercent: '15', includeIncentive: true,
  registeredCompanyName: 'DutyLaunch Solutions Private Limited',
  authorizedSignatoryName: 'Moqsood Ahmed',
  authorizedSignatoryDesignation: 'Founder and CEO',
  duties: [...DEFAULT_DUTIES],
};

function LetterEditor({ letter, onSaved, onClose }) {
  const [form, setForm] = useState(() => {
    if (!letter) return { ...EMPTY };
    return {
      ...EMPTY, ...letter,
      duties: letter.duties?.length > 0 ? letter.duties : getDutiesForDesignation(letter.designation),
    };
  });
  const [empSearch, setEmpSearch] = useState('');
  const [employees, setEmployees] = useState([]);
  const [savedId, setSavedId] = useState(letter?._id || null);
  const [saving, setSaving] = useState(false);
  const [customDesig, setCustomDesig] = useState(false); // true when "Create new role" selected
  const [generating, setGenerating] = useState(false);
  const [pdfReady, setPdfReady] = useState(!!letter?.pdfPath);
  const [letterStatus, setLetterStatus] = useState(letter?.status || 'DRAFT');
  const [signing, setSigning] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [showEmailPrompt, setShowEmailPrompt] = useState(false);
  const [signingEmail, setSigningEmail] = useState(letter?.employee?.email || '');
  const [signingUrl, setSigningUrl] = useState(letter?.documensoSigningUrl || null);
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    employeeAPI.list({ limit: 200, status: 'ACTIVE' })
      .then(r => setEmployees(r.data.data || []))
      .catch(() => {});
  }, []);

  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  const pickEmployee = emp => {
    setEmpSearch('');
    setForm(f => {
      const desig = emp.designation || f.designation;
      const duties = f.duties?.length > 0 && f.duties !== DEFAULT_DUTIES
        ? f.duties : getDutiesForDesignation(desig);
      return {
        ...f,
        employeeCode: emp.employeeCode || f.employeeCode,
        employeeFullName: emp.fullName || f.employeeFullName,
        employeeFirstName: emp.firstName || (emp.fullName?.split(' ')[0]) || f.employeeFirstName,
        designation: desig,
        workLocation: emp.workLocation || f.workLocation,
        joiningDate: emp.dateOfJoining
          ? new Date(emp.dateOfJoining).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
          : f.joiningDate,
        duties,
      };
    });
  };

  const loadRoleDuties = (desig) => {
    const duties = getDutiesForDesignation(desig);
    setForm(f => ({ ...f, designation: desig, duties }));
  };

  const updateDuty = (i, v) => setForm(f => { const d = [...f.duties]; d[i] = v; return { ...f, duties: d }; });
  const addDuty = () => setForm(f => ({ ...f, duties: [...f.duties, ''] }));
  const removeDuty = i => setForm(f => ({ ...f, duties: f.duties.filter((_, j) => j !== i) }));
  const resetDuties = () => setForm(f => ({ ...f, duties: getDutiesForDesignation(f.designation) }));
  const moveDuty = (i, dir) => setForm(f => {
    const j = i + dir;
    if (j < 0 || j >= f.duties.length) return f;
    const d = [...f.duties];
    [d[i], d[j]] = [d[j], d[i]];
    return { ...f, duties: d };
  });

  const validate = () => {
    const e = {};
    if (!form.employeeFullName?.trim()) e.employeeFullName = 'Required';
    if (!form.designation?.trim())      e.designation = 'Required';
    if (!form.joiningDate?.trim())      e.joiningDate = 'Required';
    if (!form.dateOfIssue?.trim())      e.dateOfIssue = 'Required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) { setMsg({ type: 'error', text: 'Please fill required fields.' }); return; }
    setSaving(true); setMsg({});
    try {
      let res;
      if (savedId) {
        res = await appointmentLetterAPI.update(savedId, form);
      } else {
        res = await appointmentLetterAPI.create(form);
        setSavedId(res.data.data._id);
      }
      setMsg({ type: 'success', text: 'Saved.' });
      onSaved();
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.error?.message || 'Save failed.' });
    } finally { setSaving(false); }
  };

  const handleGenerate = async () => {
    if (!validate()) { setMsg({ type: 'error', text: 'Please fill required fields before generating.' }); return; }
    let id = savedId;
    if (!id) {
      setSaving(true);
      try {
        const res = await appointmentLetterAPI.create(form);
        id = res.data.data._id;
        setSavedId(id);
        onSaved();
      } catch (err) {
        setMsg({ type: 'error', text: 'Save failed.' });
        setSaving(false); return;
      }
      setSaving(false);
    } else {
      // Save latest changes first
      try { await appointmentLetterAPI.update(id, form); } catch (_) {}
    }

    setGenerating(true); setMsg({});
    try {
      await appointmentLetterAPI.generate(id);
      setPdfReady(true);
      setMsg({ type: 'success', text: 'PDF generated! Click Download.' });
      onSaved();
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.error?.message || 'PDF generation failed.' });
    } finally { setGenerating(false); }
  };

  const handleSendForSigning = async () => {
    if (!savedId) { setMsg({ type: 'error', text: 'Save the letter first.' }); return; }
    if (!signingEmail.trim()) { setMsg({ type: 'error', text: 'Enter employee email.' }); return; }
    setSigning(true); setMsg({}); setShowEmailPrompt(false);
    try {
      const res = await appointmentLetterAPI.sendForSigning(savedId, { employeeEmail: signingEmail });
      setLetterStatus('SENT_FOR_SIGNING');
      setSigningUrl(res.data.data.signingUrl);
      setMsg({ type: 'success', text: 'Sent for signing! Employee will receive an email from Documenso.' });
      onSaved();
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.error?.message || 'Failed to send for signing.' });
    } finally { setSigning(false); }
  };

  const handleCancelSigning = async () => {
    if (!savedId) return;
    setCancelling(true); setMsg({});
    try {
      await appointmentLetterAPI.cancelSigning(savedId, { reason: 'Cancelled by HR' });
      setLetterStatus('GENERATED');
      setSigningUrl(null);
      setMsg({ type: 'success', text: 'Signing request cancelled. Letter reverted to Generated.' });
      onSaved();
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.error?.message || 'Cancel failed.' });
    } finally { setCancelling(false); }
  };

  const handleSyncStatus = async () => {
    if (!savedId) return;
    setSyncing(true); setMsg({});
    try {
      const res = await appointmentLetterAPI.syncStatus(savedId);
      const { status, documensoStatus, signedAt } = res.data.data;
      setLetterStatus(status);
      if (status === 'SIGNED') {
        setMsg({ type: 'success', text: `Signed! ✅ Employee signed on ${signedAt ? new Date(signedAt).toLocaleDateString('en-IN') : 'recently'}.` });
      } else {
        setMsg({ type: 'success', text: `Status synced: ${documensoStatus || status}` });
      }
      onSaved();
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.error?.message || 'Sync failed.' });
    } finally { setSyncing(false); }
  };

  const filtered = empSearch.length > 1
    ? employees.filter(e =>
        e.fullName.toLowerCase().includes(empSearch.toLowerCase()) ||
        e.employeeCode?.toLowerCase().includes(empSearch.toLowerCase()))
    : [];

  const ic = (err) => `w-full rounded-lg border px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-primary-400 ${
    err ? 'border-red-400 focus:ring-red-400' : 'border-gray-200 focus:border-primary-400'
  }`;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-gray-100">
      {/* Top bar */}
      <div className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-2.5 shadow-sm flex-shrink-0">
        <div className="flex items-center gap-2">
          <FileText className="h-5 w-5 text-primary-600" />
          <span className="font-semibold text-gray-800">Appointment Letter Builder</span>
          {savedId && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500">v{letter?.version || 1}</span>}
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          {msg.text && (
            <span className={`flex items-center gap-1 text-sm ${msg.type === 'error' ? 'text-red-600' : 'text-green-600'}`}>
              {msg.type === 'error' ? <AlertCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
              {msg.text}
            </span>
          )}
          <button onClick={handleSave} disabled={saving} className="btn-secondary flex items-center gap-1.5 py-1.5 text-sm">
            {saving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Draft
          </button>
          <button onClick={handleGenerate} disabled={generating || saving} className="btn-primary flex items-center gap-1.5 py-1.5 text-sm">
            {generating ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
            Generate PDF
          </button>
          {pdfReady && savedId && (
            <button
              onClick={() => appointmentLetterAPI.downloadPDF(savedId, `appointment_${form.employeeFullName || savedId}.pdf`).catch(() => {})}
              className="btn-secondary flex items-center gap-1.5 py-1.5 text-sm"
            >
              <Download className="h-4 w-4" /> Download
            </button>
          )}
          {/* Send for Signing — only when PDF is generated */}
          {pdfReady && savedId && letterStatus === 'GENERATED' && (
            <button
              onClick={() => setShowEmailPrompt(true)}
              disabled={signing}
              className="btn-primary flex items-center gap-1.5 py-1.5 text-sm bg-indigo-600 hover:bg-indigo-700"
            >
              <Send className="h-4 w-4" /> Send for Signing
            </button>
          )}
          {/* Cancel signing — only when sent */}
          {savedId && letterStatus === 'SENT_FOR_SIGNING' && (
            <button
              onClick={handleCancelSigning}
              disabled={cancelling}
              className="btn-secondary flex items-center gap-1.5 py-1.5 text-sm text-red-600 border-red-300"
            >
              {cancelling ? <RefreshCw className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
              Cancel Signing
            </button>
          )}
          {/* Sync status — when sent or signed */}
          {savedId && (letterStatus === 'SENT_FOR_SIGNING' || letterStatus === 'SIGNED') && (
            <button
              onClick={handleSyncStatus}
              disabled={syncing}
              className="btn-secondary flex items-center gap-1.5 py-1.5 text-sm"
            >
              {syncing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <RotateCw className="h-4 w-4" />}
              Refresh Status
            </button>
          )}
          <button onClick={onClose} className="btn-ghost p-1.5"><X className="h-4 w-4" /></button>
        </div>
      </div>

      {/* Email prompt modal for Send for Signing */}
      {showEmailPrompt && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl p-6 w-[360px] space-y-4">
            <div className="flex items-center gap-2">
              <Mail className="h-5 w-5 text-indigo-600" />
              <span className="font-semibold text-gray-800">Send for e-Signing</span>
            </div>
            <p className="text-sm text-gray-500">The employee will receive an email from Documenso with a signing link.</p>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Employee Email *</label>
              <input
                type="email"
                value={signingEmail}
                onChange={e => setSigningEmail(e.target.value)}
                placeholder="employee@example.com"
                className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-400"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setShowEmailPrompt(false)} className="btn-secondary py-1.5 px-3 text-sm">Cancel</button>
              <button
                onClick={handleSendForSigning}
                disabled={signing || !signingEmail.trim()}
                className="btn-primary py-1.5 px-3 text-sm bg-indigo-600 hover:bg-indigo-700 flex items-center gap-1.5"
              >
                {signing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Send Now
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Signing URL banner — fallback direct link HR can share */}
      {signingUrl && letterStatus === 'SENT_FOR_SIGNING' && (
        <div className="bg-indigo-50 border-b border-indigo-200 px-4 py-2 flex items-center gap-2 text-sm text-indigo-700 flex-shrink-0">
          <Send className="h-4 w-4 flex-shrink-0" />
          <span className="font-medium">Sent for signing.</span>
          <span className="text-indigo-500">Direct link (share if email doesn't arrive):</span>
          <a href={signingUrl} target="_blank" rel="noopener noreferrer"
            className="underline truncate max-w-xs hover:text-indigo-900">{signingUrl}</a>
        </div>
      )}

      {/* Body: left form + right A4 preview */}
      <div className="flex flex-1 overflow-hidden">

        {/* ── LEFT: Form ── */}
        <div className="w-full lg:w-[400px] flex-shrink-0 overflow-y-auto bg-white border-r border-gray-200 p-4 space-y-5">

          {/* Employee auto-fill */}
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">
              Auto-fill from Employee
            </label>
            <div className="relative">
              <div className="flex items-center rounded-lg border border-gray-200 px-3 py-2 gap-2 bg-white">
                <Search className="h-4 w-4 text-gray-400 flex-shrink-0" />
                <input
                  className="flex-1 text-sm outline-none"
                  placeholder="Search by name or code…"
                  value={empSearch}
                  onChange={e => setEmpSearch(e.target.value)}
                />
              </div>
              {filtered.length > 0 && (
                <div className="absolute z-20 w-full mt-1 rounded-lg border border-gray-200 bg-white shadow-lg max-h-48 overflow-y-auto">
                  {filtered.slice(0, 8).map(emp => (
                    <button key={emp._id} onClick={() => pickEmployee(emp)}
                      className="w-full px-3 py-2 text-left text-sm hover:bg-gray-50 flex items-center gap-2">
                      <User className="h-4 w-4 text-gray-400 flex-shrink-0" />
                      <span className="font-medium truncate">{emp.fullName}</span>
                      <span className="text-gray-400 text-xs flex-shrink-0">{emp.employeeCode}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Letter details */}
          <FS title="Letter Details">
            <FI label="Date of Issue *" error={errors.dateOfIssue}>
              <input
                type="date"
                className={ic(errors.dateOfIssue)}
                value={dateToInput(form.dateOfIssue)}
                onChange={e => setForm(f => ({ ...f, dateOfIssue: fmtDate(e.target.value) }))}
              />
            </FI>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <FI label="Offer Letter Date">
                <input
                  type="date"
                  className={ic()}
                  value={dateToInput(form.offerLetterDate)}
                  onChange={e => setForm(f => ({ ...f, offerLetterDate: fmtDate(e.target.value) }))}
                />
              </FI>
              <FI label="Offer Letter Joining Date">
                <input
                  type="date"
                  className={ic()}
                  value={dateToInput(form.offerLetterJoiningDate)}
                  onChange={e => setForm(f => ({ ...f, offerLetterJoiningDate: fmtDate(e.target.value) }))}
                />
              </FI>
            </div>
          </FS>

          {/* Employee */}
          <FS title="Employee">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <FI label="Employee Code">
                <input className={ic()} value={form.employeeCode} onChange={set('employeeCode')} placeholder="EMP-001" />
              </FI>
              <FI label="Joining Date *" error={errors.joiningDate}>
                <input className={ic(errors.joiningDate)} value={form.joiningDate} onChange={set('joiningDate')} placeholder="15 August 2026" />
              </FI>
            </div>
            <FI label="Full Name (with Mr./Ms.) *" error={errors.employeeFullName}>
              <input className={ic(errors.employeeFullName)} value={form.employeeFullName} onChange={set('employeeFullName')} placeholder="Mr. Srinivas" />
            </FI>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <FI label="First Name">
                <input className={ic()} value={form.employeeFirstName} onChange={set('employeeFirstName')} placeholder="Srinivas" />
              </FI>
              <FI label="Work Location">
                <input className={ic()} value={form.workLocation} onChange={set('workLocation')} placeholder="Bengaluru" />
              </FI>
            </div>
            <FI label="Reporting Manager">
              <input className={ic()} value={form.reportingManager} onChange={set('reportingManager')} placeholder="management/person" />
            </FI>
          </FS>

          {/* Role & Designation */}
          <FS title="Role & Designation">
            <FI label="Designation *" error={errors.designation}>
              {customDesig ? (
                <div className="flex gap-2">
                  <input
                    className={ic(errors.designation) + ' flex-1'}
                    value={form.designation}
                    onChange={e => loadRoleDuties(e.target.value)}
                    placeholder="Type new role name…"
                    autoFocus
                  />
                  <button
                    type="button"
                    className="btn-ghost text-xs text-gray-500 whitespace-nowrap"
                    onClick={() => { setCustomDesig(false); loadRoleDuties(''); }}
                  >Cancel</button>
                </div>
              ) : (
                <select
                  className={ic(errors.designation)}
                  value={form.designation}
                  onChange={e => {
                    if (e.target.value === '__custom__') { setCustomDesig(true); loadRoleDuties(''); }
                    else loadRoleDuties(e.target.value);
                  }}
                >
                  <option value="" disabled>Select a role…</option>
                  {DESIGNATIONS.map(r => <option key={r} value={r}>{r}</option>)}
                  <option value="__custom__">＋ Create new role…</option>
                </select>
              )}
            </FI>
            <p className="text-xs text-gray-400">Duties below auto-load based on designation. You can edit them.</p>
          </FS>

          {/* Compensation */}
          <FS title="Compensation">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <FI label="Monthly Salary (₹)">
                <input
                  className={ic()}
                  value={form.compensation}
                  onChange={e => {
                    const val = e.target.value.replace(/,/g, '');
                    const words = numberToWords(val).trim();
                    setForm(f => ({ ...f, compensation: e.target.value, compensationWords: words }));
                  }}
                  placeholder="30000"
                />
              </FI>
              <FI label="In Words">
                <input
                  className={ic() + ' bg-gray-50'}
                  value={form.compensationWords}
                  onChange={set('compensationWords')}
                  placeholder="Auto-filled from amount"
                />
              </FI>
            </div>
            <label className="flex items-center gap-2 text-sm mt-2">
              <input
                type="checkbox"
                checked={form.includeIncentive}
                onChange={e => setForm(f => ({ ...f, includeIncentive: e.target.checked }))}
                className="rounded border-gray-300 text-primary-600 focus:ring-primary-400"
              />
              Include Performance-Based Incentive section
            </label>
            {form.includeIncentive && (
              <FI label="Performance Incentive %">
                <input className={ic()} type="number" value={form.incentivePercent} onChange={set('incentivePercent')} placeholder="15" min="0" max="100" />
              </FI>
            )}
          </FS>

          {/* Duties */}
          <FS title="Key Duties & Responsibilities">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs text-gray-400">{form.duties.length} items</span>
              <button onClick={resetDuties} className="flex items-center gap-1 text-xs text-primary-600 hover:underline">
                <RotateCcw className="h-3 w-3" /> Reset for {form.designation || 'role'}
              </button>
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {form.duties.map((d, i) => (
                <div key={i} className="flex gap-1.5">
                  <div className="flex flex-col flex-shrink-0 mt-1">
                    <button
                      onClick={() => moveDuty(i, -1)}
                      disabled={i === 0}
                      className="text-gray-400 hover:text-primary-600 disabled:opacity-25 disabled:hover:text-gray-400"
                      title="Move up"
                    >
                      <ChevronUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => moveDuty(i, 1)}
                      disabled={i === form.duties.length - 1}
                      className="text-gray-400 hover:text-primary-600 disabled:opacity-25 disabled:hover:text-gray-400"
                      title="Move down"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <textarea
                    className="flex-1 rounded border border-gray-200 px-2 py-1 text-xs resize-none focus:outline-none focus:ring-1 focus:ring-primary-400"
                    rows={2}
                    value={d}
                    onChange={e => updateDuty(i, e.target.value)}
                    placeholder="Duty…"
                  />
                  <button onClick={() => removeDuty(i)} className="text-red-400 hover:text-red-600 flex-shrink-0 self-start mt-1">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <button onClick={addDuty} className="text-xs text-primary-600 hover:underline mt-1">+ Add Duty</button>
          </FS>

          {/* Company & Signatory */}
          <FS title="Company & Signatory">
            <FI label="Registered Company Name">
              <input className={ic()} value={form.registeredCompanyName} onChange={set('registeredCompanyName')} />
            </FI>
            <FI label="Authorized Signatory Name">
              <input className={ic()} value={form.authorizedSignatoryName} onChange={set('authorizedSignatoryName')} placeholder="Moqsood Ahmed" />
            </FI>
            <FI label="Signatory Designation">
              <input className={ic()} value={form.authorizedSignatoryDesignation} onChange={set('authorizedSignatoryDesignation')} placeholder="Founder and CEO" />
            </FI>
          </FS>
        </div>

        {/* ── RIGHT: A4 Preview ── */}
        <div className="flex-1 overflow-hidden hidden lg:block">
          <div className="h-full overflow-auto bg-gray-400 p-4">
            <div className="text-center text-xs text-gray-100 mb-3 font-medium tracking-wide uppercase">
              Live A4 Preview · Scroll to see full letter
            </div>
            {/* Stacked A4 pages, scaled to fit viewport width */}
            <ScaledPreview scale={0.75}>
              <A4Preview f={form} />
            </ScaledPreview>
          </div>
        </div>
      </div>
    </div>
  );
}

// Wraps scaled content and collapses the wrapper's layout box to match the
// visually-scaled size, so a variable (multi-page) height doesn't leave a
// stale blank gap below it — `transform: scale` alone does not shrink the
// space an element reserves in normal flow.
function ScaledPreview({ scale, children }) {
  const innerRef = useRef(null);
  const [height, setHeight] = useState(null);

  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const update = () => setHeight(el.offsetHeight * scale);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [scale]);

  return (
    <div className="flex justify-center" style={{ width: '100%', height: height ?? undefined }}>
      <div style={{ width: `${A4_WIDTH_MM * scale}mm` }}>
        <div ref={innerRef} style={{ width: '210mm', transform: `scale(${scale})`, transformOrigin: 'top center' }}>
          {children}
        </div>
      </div>
    </div>
  );
}

function FS({ title, children }) {
  return (
    <div className="rounded-lg border border-gray-100 bg-gray-50 p-3 space-y-2">
      <div className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">{title}</div>
      {children}
    </div>
  );
}

function FI({ label, children, error }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-600 mb-1">
        {label}
        {error && <span className="ml-2 text-red-500">{error}</span>}
      </label>
      {children}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function AppointmentLetters() {
  const { user, isElevated, organization, setOrganization } = useAuth();
  const canManage = isElevated || user?.role === 'HR_ADMIN';
  const isDutyLaunch = organization?.organizationId === 'ORG-DUTYLAUNCH';
  const hasCustomTemplate = isDutyLaunch || Boolean(organization?.customAppointmentTemplateConfigured);

  const [letters, setLetters] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [editor, setEditor] = useState(undefined);
  const [sampleOpen, setSampleOpen] = useState(false);
  const [tplBuilderOpen, setTplBuilderOpen] = useState(false);
  const [savingTpl, setSavingTpl] = useState(false);
  const [existingTplId, setExistingTplId] = useState(null);
  const [tplForm, setTplForm] = useState({
    name: `${organization?.companyName || 'Organization'} Appointment Letter`,
    headerTitle: 'LETTER OF APPOINTMENT',
    signerName: '',
    signerTitle: 'Authorised Signatory',
    letterheadHeaderUrl: '',
    letterheadFooterUrl: '',
    footerText: '',
    bodyContent: `Date: {{current_date}}\n\nTo,\n{{employee_name}}\nEmployee Code: {{employee_code}}\n\nSubject: Appointment for the Position of {{designation}}\n\nDear {{employee_name}},\n\n{{company_name}} is pleased to appoint you as {{designation}} in the {{department}} department, effective {{joining_date}} at {{work_location}}.\n\n1. Compensation\nYour gross compensation shall be {{salary}}, subject to applicable statutory deductions.\n\n2. Reporting & Duties\nYou will report to {{manager_name}} and perform duties assigned to your role.\n\n3. Confidentiality & Policies\nYou agree to abide by all company policies, confidentiality obligations, and workplace standards.\n\nFor {{company_name}},`,
  });
  const [uploadingHeader, setUploadingHeader] = useState(false);
  const [uploadingFooter, setUploadingFooter] = useState(false);

  const handleUploadLetterhead = async (file, which) => {
    if (!file) return;
    if (which === 'header') setUploadingHeader(true);
    else setUploadingFooter(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('type', 'ASSET');
      fd.append('name', `letterhead-${which}-${file.name}`);
      const res = await organizationAPI.uploadAsset(fd);
      const url = res.data?.data?.asset?.url || '';
      if (url) {
        setTplForm((f) => ({
          ...f,
          ...(which === 'header' ? { letterheadHeaderUrl: url } : { letterheadFooterUrl: url }),
        }));
        toast.success(`Letterhead ${which} uploaded`);
      }
    } catch (err) {
      toast.error(err.response?.data?.error?.message || `Failed to upload letterhead ${which}`);
    } finally {
      if (which === 'header') setUploadingHeader(false);
      else setUploadingFooter(false);
    }
  };
  const LIMIT = 20;
  const totalPages = Math.ceil(total / LIMIT);

  useEffect(() => {
    if (!canManage) return;
    documentTemplateAPI.list({ category: 'APPOINTMENT_LETTER' })
      .then((res) => {
        const list = res.data?.data || [];
        if (list.length > 0) {
          const tpl = list[0];
          setExistingTplId(tpl._id);
          setTplForm((prev) => ({
            ...prev,
            name: tpl.name || prev.name,
            headerTitle: tpl.headerTitle || prev.headerTitle,
            signerName: tpl.signerName || '',
            signerTitle: tpl.signerTitle || 'Authorised Signatory',
            letterheadHeaderUrl: tpl.letterheadHeaderUrl || '',
            letterheadFooterUrl: tpl.letterheadFooterUrl || '',
            footerText: tpl.footerText || '',
            bodyContent: tpl.bodyContent || prev.bodyContent,
          }));
        }
      })
      .catch(() => {});
  }, [canManage]);

  const handleSaveOrgTemplate = async (e) => {
    e.preventDefault();
    if (!tplForm.bodyContent.trim()) {
      toast.error('Please enter your appointment letter content.');
      return;
    }
    setSavingTpl(true);
    try {
      const payload = {
        ...tplForm,
        category: 'APPOINTMENT_LETTER',
        status: 'PUBLISHED',
        isDefault: true,
      };
      const res = existingTplId
        ? await documentTemplateAPI.update(existingTplId, payload)
        : await documentTemplateAPI.create(payload);
      if (res.data?.data?._id) setExistingTplId(res.data.data._id);
      if (organization) {
        setOrganization({ ...organization, customAppointmentTemplateConfigured: true });
      }
      toast.success('Organization appointment letter template saved. Candidate letter generation is now unlocked.');
      setTplBuilderOpen(false);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to save template.');
    } finally {
      setSavingTpl(false);
    }
  };

  const fetchLetters = useCallback(async () => {
    setLoading(true);
    try {
      const res = await appointmentLetterAPI.list({ page, limit: LIMIT });
      setLetters(res.data.data || []);
      setTotal(res.data.meta?.total || 0);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }, [page]);

  useEffect(() => { fetchLetters(); }, [fetchLetters]);

  const openEdit = async id => {
    try {
      const res = await appointmentLetterAPI.get(id);
      setEditor(res.data.data);
    } catch { alert('Failed to load letter.'); }
  };

  const STATUS_CLS = {
    DRAFT:            'bg-gray-100 text-gray-600',
    GENERATED:        'bg-blue-100 text-blue-700',
    SENT_FOR_SIGNING: 'bg-indigo-100 text-indigo-700',
    SIGNED:           'bg-green-100 text-green-700',
    ISSUED:           'bg-green-100 text-green-700',
  };

  const [syncingId, setSyncingId] = useState(null);
  const handleListSync = async (id) => {
    setSyncingId(id);
    try {
      await appointmentLetterAPI.syncStatus(id);
      await loadLetters();
    } catch (_) {}
    setSyncingId(null);
  };

  return (
    <div>
      <PageHeader
        title="Appointment Letters"
        subtitle="Build your organization template and issue official appointment letters."
        actions={canManage && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setSampleOpen(true)} className="btn-secondary flex items-center gap-2 text-xs">
              <Eye className="h-4 w-4" /> Reference Sample
            </button>
            <button type="button" onClick={() => setTplBuilderOpen(true)} className="btn-secondary flex items-center gap-2 text-xs">
              <FileCode2 className="h-4 w-4" /> {hasCustomTemplate ? 'Customize Org Template' : 'Build Org Template'}
            </button>
            {hasCustomTemplate && (
              <button onClick={() => setEditor(null)} className="btn-primary flex items-center gap-2">
                <Plus className="h-4 w-4" /> New Letter
              </button>
            )}
          </div>
        )}
      />

      {!hasCustomTemplate && canManage && (
        <div className="card mb-5 border-2 border-amber-200 bg-amber-50/70 p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-amber-900">
                <Lock className="h-5 w-5" />
                <h2 className="text-base font-bold">Build Your Organization Appointment Letter Template First</h2>
              </div>
              <p className="text-sm text-amber-800">
                Candidate letter creation is locked until your organization configures its own appointment letter template and terms.
                You can inspect the read-only reference sample for structural guidance, then build your own template.
              </p>
            </div>
            <div className="flex flex-shrink-0 flex-wrap gap-2">
              <button type="button" onClick={() => setSampleOpen(true)} className="btn-secondary">
                <Eye className="h-4 w-4" /> View Reference Sample
              </button>
              <button type="button" onClick={() => setTplBuilderOpen(true)} className="btn-primary">
                <FileCode2 className="h-4 w-4" /> Build Template Now
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        {loading ? <LoadingBlock /> : letters.length === 0 ? (
          <EmptyState icon={FileText} title="No appointment letters yet"
            description={hasCustomTemplate
              ? 'Create your first official appointment letter.'
              : 'Build and save your organization appointment letter template to unlock letter generation.'}
            action={canManage && (
              hasCustomTemplate ? (
                <button onClick={() => setEditor(null)} className="btn-primary flex items-center gap-2">
                  <Plus className="h-4 w-4" /> Create Letter
                </button>
              ) : (
                <button onClick={() => setTplBuilderOpen(true)} className="btn-primary flex items-center gap-2">
                  <FileCode2 className="h-4 w-4" /> Build Organization Template
                </button>
              )
            )}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide border-b border-gray-100">
                  <th className="px-4 py-3 text-left">Employee</th>
                  <th className="px-4 py-3 text-left">Designation</th>
                  <th className="px-4 py-3 text-left">Joining Date</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Ver.</th>
                  <th className="px-4 py-3 text-left">Created</th>
                  <th className="px-4 py-3 text-left">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {letters.map(l => (
                  <tr key={l._id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <div className="font-medium">{l.employeeFullName || l.employee?.fullName || '—'}</div>
                      <div className="text-xs text-gray-400">{l.employeeCode || l.employee?.employeeCode}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600 max-w-[160px] truncate">{l.designation || '—'}</td>
                    <td className="px-4 py-3 text-xs text-gray-600">{l.joiningDate || '—'}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_CLS[l.status] || 'bg-gray-100'}`}>
                        {l.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500">v{l.version}</td>
                    <td className="px-4 py-3 text-xs text-gray-500">
                      {new Date(l.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button onClick={() => openEdit(l._id)} className="text-primary-600 hover:text-primary-800" title="Edit">
                          <Edit2 className="h-4 w-4" />
                        </button>
                        {l.pdfPath && (
                          <button
                            onClick={() => appointmentLetterAPI.downloadPDF(l._id, `appointment_${l.employeeFullName || l._id}.pdf`).catch(() => {})}
                            className="text-green-600 hover:text-green-800" title="Download PDF"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                        )}
                        {l.status === 'SENT_FOR_SIGNING' && (
                          <button
                            onClick={() => handleListSync(l._id)}
                            disabled={syncingId === l._id}
                            className="text-indigo-600 hover:text-indigo-800" title="Refresh signing status"
                          >
                            <RotateCw className={`h-4 w-4 ${syncingId === l._id ? 'animate-spin' : ''}`} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3">
            <p className="text-sm text-gray-500">Page {page} of {totalPages}</p>
            <div className="flex gap-2">
              <button onClick={() => setPage(p => Math.max(1, p-1))} disabled={page===1} className="btn-secondary py-1 px-2"><ChevronLeft className="h-4 w-4" /></button>
              <button onClick={() => setPage(p => Math.min(totalPages, p+1))} disabled={page===totalPages} className="btn-secondary py-1 px-2"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
        )}
      </div>

      {editor !== undefined && hasCustomTemplate && (
        <LetterEditor letter={editor} onSaved={fetchLetters} onClose={() => setEditor(undefined)} />
      )}

      {/* Read-Only Reference Sample Modal */}
      <Modal open={sampleOpen} onClose={() => setSampleOpen(false)} title="Reference Sample — Appointment Letter (Read-Only)" size="lg">
        <div className="space-y-4">
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            <strong>Notice:</strong> This is an illustrative reference sample only to show standard corporate structure. It is not an official original template, cannot be modified here, and cannot be issued directly. Build your own organization template with your company details.
          </div>
          <div className="relative select-none rounded-xl border border-gray-200 bg-white p-6 text-xs leading-relaxed text-gray-800 shadow-inner">
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-3xl font-bold uppercase tracking-widest text-gray-300/40 -rotate-12">
              REFERENCE SAMPLE ONLY
            </div>
            <div className="relative space-y-3">
              <div className="border-b border-gray-200 pb-3 text-center">
                <p className="text-sm font-bold text-gray-900">[YOUR COMPANY NAME]</p>
                <p className="text-[11px] text-gray-500">[Registered Office Address · Contact Email]</p>
              </div>
              <p className="text-center text-sm font-bold underline">LETTER OF APPOINTMENT</p>
              <p><strong>Date:</strong> [Date of Issue]</p>
              <p><strong>To,</strong><br />[Candidate Full Name]<br />[Employee Code]</p>
              <p><strong>Subject:</strong> Appointment for the Position of [Designation]</p>
              <p>Dear [Candidate Name],</p>
              <p>Further to your acceptance of our offer, [Your Company Name] is pleased to appoint you as [Designation] in the [Department] department effective [Joining Date] at [Work Location].</p>
              <p><strong>1. Compensation & Statutory Deductions:</strong> Your gross compensation will be [Amount] per month/annum, subject to applicable PF, PT, and Income Tax deductions.</p>
              <p><strong>2. Probation & Notice Period:</strong> Standard probation duration, confirmation terms, and notice period obligations as per company policy.</p>
              <p><strong>3. Confidentiality & Conduct:</strong> Protection of proprietary data, intellectual property, and workplace code of conduct.</p>
              <p className="pt-4"><strong>For [Your Company Name]</strong><br />[Authorised Signatory Name & Designation]</p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setSampleOpen(false)}>Close</button>
            <button type="button" className="btn-primary" onClick={() => { setSampleOpen(false); setTplBuilderOpen(true); }}>
              Build My Organization Template
            </button>
          </div>
        </div>
      </Modal>

      {/* Organization Custom Appointment Template Builder Modal */}
      <Modal open={tplBuilderOpen} onClose={() => setTplBuilderOpen(false)} title="Build Organization Appointment Letter Template" size="lg">
        <form onSubmit={handleSaveOrgTemplate} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="form-label">Template Name</label>
              <input className="input" required value={tplForm.name} onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })} />
            </div>
            <div>
              <label className="form-label">Document Header Title</label>
              <input className="input" required value={tplForm.headerTitle} onChange={(e) => setTplForm({ ...tplForm, headerTitle: e.target.value })} />
            </div>
            <div>
              <label className="form-label">Authorised Signatory Name</label>
              <input className="input" value={tplForm.signerName} onChange={(e) => setTplForm({ ...tplForm, signerName: e.target.value })} placeholder="e.g., Managing Director / HR Head" />
            </div>
            <div>
              <label className="form-label">Signatory Title</label>
              <input className="input" value={tplForm.signerTitle} onChange={(e) => setTplForm({ ...tplForm, signerTitle: e.target.value })} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3.5 sm:grid-cols-2">
            <div>
              <label className="form-label">Letterhead Header Image (optional)</label>
              <div className="flex items-center gap-2">
                <label className="btn-secondary cursor-pointer text-xs">
                  {uploadingHeader ? 'Uploading...' : 'Upload Header'}
                  <input type="file" accept=".png,.jpg,.jpeg,.webp" className="hidden" onChange={(e) => handleUploadLetterhead(e.target.files?.[0], 'header')} />
                </label>
                {tplForm.letterheadHeaderUrl && (
                  <img src={tplForm.letterheadHeaderUrl} alt="Letterhead Header" className="h-9 max-w-[140px] rounded border object-contain bg-white" />
                )}
              </div>
            </div>
            <div>
              <label className="form-label">Letterhead Footer Image (optional)</label>
              <div className="flex items-center gap-2">
                <label className="btn-secondary cursor-pointer text-xs">
                  {uploadingFooter ? 'Uploading...' : 'Upload Footer'}
                  <input type="file" accept=".png,.jpg,.jpeg,.webp" className="hidden" onChange={(e) => handleUploadLetterhead(e.target.files?.[0], 'footer')} />
                </label>
                {tplForm.letterheadFooterUrl && (
                  <img src={tplForm.letterheadFooterUrl} alt="Letterhead Footer" className="h-9 max-w-[140px] rounded border object-contain bg-white" />
                )}
              </div>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex flex-wrap gap-1.5">
              {['{{employee_name}}', '{{employee_code}}', '{{designation}}', '{{department}}', '{{joining_date}}', '{{salary}}', '{{work_location}}', '{{manager_name}}', '{{company_name}}', '{{current_date}}'].map((phToken) => (
                <button
                  key={phToken}
                  type="button"
                  onClick={() => setTplForm((f) => ({ ...f, bodyContent: `${f.bodyContent}${f.bodyContent.endsWith(' ') ? '' : ' '}${phToken}` }))}
                  className="rounded border border-primary-200 bg-primary-50 px-2 py-0.5 font-mono text-[11px] text-primary-700 hover:bg-primary-100"
                >
                  {phToken}
                </button>
              ))}
            </div>
            <label className="form-label">Letter Body</label>
            <textarea
              className="input min-h-[240px] font-mono text-xs"
              required
              value={tplForm.bodyContent}
              onChange={(e) => setTplForm({ ...tplForm, bodyContent: e.target.value })}
            />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setTplBuilderOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={savingTpl}>
              <Save className="h-4 w-4" /> {savingTpl ? 'Saving...' : 'Save & Unlock Letter Generation'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}