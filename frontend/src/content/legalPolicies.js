export const legalPolicies = {
  privacy: {
    title: 'Privacy Policy',
    summary: 'How information is collected, used and shared when you use Pinslib to manage or join a study library.',
    sections: [
      {
        id: 'scope', title: 'About this policy',
        paragraphs: [
          'This policy describes the handling of information on the Pinslib website and library management platform. It applies to visitors, library owners, managers, staff and students.',
          'Pinslib provides software to independent libraries. A library decides how it manages its members, employees and day-to-day records. This policy explains platform processing; your library may also provide its own privacy notice for its activities.'
        ]
      },
      {
        id: 'information', title: 'Information we collect',
        paragraphs: ['Information comes from you, your library and your use of the service. Depending on your role and the features used, this includes:'],
        bullets: [
          'Account details: name, email, phone number, profile image, account role and library membership. Password-based accounts store a password hash. Google sign-in supplies account information such as your name, email and profile image.',
          'Library details: library name, address, contact information, opening hours, facilities, photos, fee schedules and directory listing information.',
          'Membership and operational records: applications, approvals, joining dates, shifts, seat assignments, QR check-ins and check-outs, attendance, leave requests, and book issues and returns.',
          'Financial and employment records: fees, dues, receipts, advances, payment methods, subscription records, ledger entries, staff wages, attendance and payroll calculations.',
          'Communications: support messages, complaints, notifications, reviews, replies and the information you choose to include in them.',
          'Technical and usage information: session identifiers, browser and device information, network information such as IP addresses, page visits and interactions collected by hosting and analytics services.'
        ]
      },
      {
        id: 'uses', title: 'How information is used',
        paragraphs: ['Information is used to create and maintain accounts, authenticate users, process library applications, operate seats and attendance, manage books, maintain financial records, administer staff and respond to support requests.'],
        bullets: [
          'Display library listings and member reviews, and help visitors find a library.',
          'Provide account notices, subscription administration and operational communications.',
          'Investigate errors or misuse, understand service usage, and improve reliability.',
          'Handle disputes and comply with applicable record-keeping and legal requirements.'
        ]
      },
      {
        id: 'sharing', title: 'Who can see information',
        paragraphs: [
          'Library owners and permitted staff can access records available to their roles for their library. Platform administrators can access account and library records for platform administration, billing, verification and support. Students can access their own account information and the features made available to them.',
          'Published library details, photos, review authors’ names, ratings, review text and owner replies are visible to visitors. Do not put private information in public listings or reviews.',
          'Service providers supporting hosting, database storage, file storage, authentication and analytics process information needed for those services. Information may also be disclosed where legally required or necessary to address fraud, security incidents or legal claims. The cross-library payment-history feature is described separately below.'
        ]
      },
      {
        id: 'payment-history', title: 'Cross-library payment history',
        paragraphs: [
          'Pinslib includes a cross-library payment-history feature. When a library reviews a student or membership application, an authorised library administrator can view matching membership and fee records from other libraries on Pinslib. Records are matched using an email address or phone number.',
          'The information shown can include the previous library’s name and city, membership status and dates, paid and unpaid months, amounts paid, outstanding dues and the last payment record. An outstanding-balance flag may also be displayed. This information is not a credit-bureau score and is not displayed in the public directory.',
          'Shared or recycled contact details can produce an incorrect match. If a record is inaccurate, contact your library so it can verify the match and coordinate correction with the library that recorded it. Libraries must use this information only for legitimate membership and payment administration, provide any required notices, and obtain any consent required by applicable law.'
        ]
      },
      {
        id: 'cookies', title: 'Cookies, analytics and camera access',
        paragraphs: [
          'A session cookie is used to keep you signed in. Blocking or deleting cookies can prevent account features from working. Your browser also controls site storage and permissions.',
          'The website includes PostHog analytics through its hosting platform. It can collect page views, device and browser details, interactions and session-replay data, depending on the service configuration. Analytics may use cookies or browser storage. This site is not limited to essential sign-in cookies.',
          'QR scanning requests camera permission through your browser. The scanner reads QR codes on your device; the attendance flow sends the decoded code and records the attendance action, rather than uploading camera footage. You can decline camera access and use the manual code entry option.',
          'Externally loaded fonts, images and linked services can receive technical information when your browser contacts them. Google sign-in, map links and other external services are also governed by their providers’ privacy notices.'
        ]
      },
      {
        id: 'storage', title: 'Storage, retention and security',
        paragraphs: [
          'Records are stored using database and file-storage services. Hosting and service providers may process information outside your location. Where applicable, transfers must be handled in accordance with relevant data-protection requirements.',
          'Account, attendance and financial records may remain after a membership ends or an account is deactivated. Deactivation or leaving a library does not automatically delete its records. Retention depends on operational needs, accounting obligations, dispute resolution and applicable law; deletion requests are reviewed in that context.',
          'Pinslib uses measures including password hashing, session-based sign-in and role-based access controls. No website or storage system can guarantee absolute security. Protect your sign-in details, use shared devices carefully and report suspected unauthorised access to your library or platform support.'
        ]
      },
      {
        id: 'choices', title: 'Your choices and requests',
        paragraphs: [
          'You can update the profile fields available in your account and manage browser cookies and camera permissions. Contact your library to correct membership, attendance, staff or fee records.',
          'Depending on applicable law, you may be able to request access to, correction of, or deletion of personal information, withdraw consent where processing relies on it, or raise a privacy grievance. Use the contact routes below and describe the request and relevant library. Identity or authority may need to be verified before records are shared or changed.',
          'Some information may need to be retained for legal, financial or dispute-related reasons. Withdrawing information needed to operate a feature may limit access to that feature. Please do not send passwords or unnecessary sensitive documents with your request.'
        ]
      },
      {
        id: 'children', title: 'Children and student accounts',
        paragraphs: [
          'Students who are below the age at which they can independently consent under applicable law should involve a parent or legal guardian before providing personal information. Libraries are responsible for obtaining any required parental permission and following applicable requirements when enrolling children.',
          'If you believe a child’s information has been provided without the required permission, contact the relevant library and ask it to escalate the matter to Pinslib support as needed.'
        ]
      },
      {
        id: 'updates', title: 'Changes to this policy',
        paragraphs: ['This policy may be updated as Pinslib’s features, providers or legal obligations change. The date at the top identifies the latest revision. Additional notice or consent will be sought where required by applicable law.']
      },
      {
        id: 'contact', title: 'Privacy questions and contact',
        support: true,
        paragraphs: [
          'Contact Pinslib support by phone, WhatsApp or email using the links below. For a privacy request, include “Privacy request” in your message or email subject, your library name and a description of the request. Do not share passwords or unnecessary sensitive documents.',
          'Library owners can also use Billing & Support → Platform Support Queries → New Query in the owner console. Students and staff can contact their library owner or desk directly for corrections to membership, attendance, staff or fee records. Visitors can use the contact details on a library’s public listing for library-specific questions.'
        ],
        links: [{ to: '/login', label: 'Sign in to your account' }, { to: '/#directory', label: 'Find your library' }]
      }
    ]
  },
  terms: {
    title: 'Terms & Conditions',
    summary: 'The terms for using Pinslib, and the responsibilities of the platform, library owners, staff and students.',
    sections: [
      {
        id: 'agreement', title: 'Using Pinslib',
        paragraphs: [
          'These terms govern access to and use of the Pinslib website and library management platform. Please read them alongside the Privacy Policy. If you do not agree with these terms, do not use the service.',
          'If you create or manage an account for a library, you must have authority to act for that library. Users must have the legal capacity or required parent or guardian permission to use the service under applicable law.'
        ]
      },
      {
        id: 'service', title: 'What the platform provides',
        paragraphs: [
          'Pinslib provides software for library listings, membership applications, seats and shifts, attendance, books, communications, fee records, staff administration and related reporting. Available features depend on your role, account status and library settings.',
          'Libraries are independently operated. Pinslib does not itself provide study seats, employ a library’s staff or make membership decisions on a library’s behalf. Directory verification is a platform status, not a guarantee of a library’s facilities, safety, service quality or financial standing.'
        ]
      },
      {
        id: 'accounts', title: 'Accounts and access',
        bullets: [
          'Provide accurate information, keep account details current and use only accounts you are authorised to access.',
          'Keep passwords and access credentials private. Inform your library or platform support if you suspect misuse.',
          'Library owners are responsible for the access they grant to managers and staff, and for reviewing that access when responsibilities change.',
          'A student application does not guarantee admission, a particular seat or a shift. The library controls approvals, allocations and membership rules.'
        ]
      },
      {
        id: 'responsibilities', title: 'Library and member responsibilities',
        paragraphs: [
          'Library owners are responsible for the accuracy and lawful use of records they or their staff enter, for communicating library rules and charges, and for responding to member and employee concerns. Obtain required permissions before uploading another person’s information or images.',
          'Students and staff must follow their library’s rules, record attendance honestly and promptly report errors. Students remain responsible for applicable dues and returning borrowed books under the library’s agreed terms.',
          'Cross-library payment history is an administrative reference, not a credit score or a substitute for checking facts. Libraries must verify disputed matches and records before relying on them, use the feature only for legitimate purposes and meet applicable privacy requirements.'
        ]
      },
      {
        id: 'billing', title: 'Fees, subscriptions and payment records',
        paragraphs: [
          'Pinslib platform subscription charges are separate from the fees a student pays to a library. Library owners should review the subscription amount, status and due date shown in Billing & Support. Students should confirm membership charges and payment instructions directly with their library.',
          'The current platform records payments entered by authorised users, including offline receipts and advances. A record marked paid or a generated receipt reflects the information entered; it is not independent confirmation of a bank transfer. These terms do not enable an online checkout or automatic debit.',
          'Library owners and authorised staff must reconcile ledger entries, receipts and pending approvals with funds actually received. Payroll, fee and financial calculations are administrative tools; review them before making payments, preparing accounts or meeting tax and employment obligations.'
        ]
      },
      {
        id: 'cancellation', title: 'Cancellations, refunds and disputes',
        paragraphs: [
          'For library membership cancellations, advance adjustments, fee corrections or refund requests, contact the library that received the payment. The library’s disclosed terms and applicable law govern those matters; Pinslib does not determine a library’s refund policy.',
          'For a Pinslib subscription cancellation, billing correction or refund request, the library owner should raise a query in Billing & Support with the relevant period and payment details. Any agreed subscription terms and applicable law govern the outcome. No automatic refund or fixed processing period is promised by these pages.',
          'Ending a membership or stopping use of the platform does not by itself clear valid outstanding dues or remove record-retention obligations. Nothing in these terms limits any mandatory refund or consumer rights.'
        ]
      },
      {
        id: 'acceptable-use', title: 'Acceptable use',
        paragraphs: ['Do not use Pinslib to:'],
        bullets: [
          'Access another account or library’s private records without permission, bypass access controls or interfere with the service.',
          'Create false attendance, payment, payroll, membership or review records, or impersonate another person.',
          'Publish unlawful, abusive, misleading or infringing content, or disclose someone else’s private information without authority.',
          'Scrape or redistribute personal records, send spam, introduce malicious software or use the platform for fraud.'
        ]
      },
      {
        id: 'content', title: 'Content and intellectual property',
        paragraphs: [
          'Pinslib’s branding, software and site materials belong to their respective rights holders. You receive permission to use the service for its intended purpose, not ownership of the software or permission to misuse the brand.',
          'You retain your rights in content you supply and grant the permissions needed to store, process and display it to operate the service. You must have the right to upload that content. Published library listings and reviews are intended to be visible to visitors; do not include information that should remain private.'
        ]
      },
      {
        id: 'availability', title: 'Availability and third-party services',
        paragraphs: [
          'Pinslib may be interrupted by maintenance, faults or events outside its reasonable control. Features may change over time. Keep appropriate copies of records you need for your business and check important actions have been recorded.',
          'Google sign-in, externally hosted content and external links may be governed by third-party terms and privacy policies. A link does not mean Pinslib guarantees or endorses every aspect of that service.'
        ]
      },
      {
        id: 'suspension', title: 'Suspension and ending access',
        paragraphs: [
          'Access may be restricted or suspended for misuse, security concerns, inactive subscriptions or other breaches of these terms, subject to applicable law. A suspended library may have read-only access while its owner contacts platform support.',
          'Library owners control student and staff membership access. Deactivating an account or ending a membership is not the same as deleting its records. The Privacy Policy explains retention and the available routes for personal-information requests.'
        ]
      },
      {
        id: 'liability', title: 'Liability and applicable law',
        paragraphs: [
          'To the extent permitted by applicable law, Pinslib does not guarantee uninterrupted or error-free service, and is not responsible for an independent library’s services, inaccurate user-entered records or losses caused by unauthorised use outside its reasonable control.',
          'Nothing in these terms excludes or limits liability or rights that cannot lawfully be excluded or limited, including mandatory consumer and data-protection rights. Disputes are subject to applicable law and the courts or authorities with lawful jurisdiction. Please first use the contact routes below to seek a resolution.'
        ]
      },
      {
        id: 'changes-contact', title: 'Changes and contact',
        support: true,
        paragraphs: [
          'These terms may change as the service evolves. The date at the top identifies the latest revision. Additional notice or agreement will be provided where required by law.',
          'For questions about Pinslib or these terms, contact support by phone, WhatsApp or email using the links below. Library owners can also raise platform questions through Billing & Support → Platform Support Queries → New Query in their console.',
          'Students, staff and visitors should contact the relevant library for membership, employment, facility or library-fee matters. The library’s contact details are available on its public listing where published. Pinslib support can help with platform-related concerns.'
        ],
        links: [{ to: '/login', label: 'Sign in to your account' }, { to: '/#directory', label: 'Find your library' }]
      }
    ]
  }
};
