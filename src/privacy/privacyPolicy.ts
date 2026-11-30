/** Shared by the offline app screen and the public HTML policy. */
export const PRIVACY_POLICY={
  title:'Petriverse Privacy Policy',
  effectiveDate:'29 November 2026',
  developer:'Henri Hubert / AI Engineer Hub',
  contactUrl:'https://aiengineerhub.com/contact',
  introduction:'Petriverse is a free, offline game developed for mobile by Henri Hubert / AI Engineer Hub. This policy explains how the mobile game handles information.',
  sections:[
    {title:'Information stored on your device',paragraphs:[
      'The game stores your journey progress, recovery saves, discoveries, scores, Home Pond residents and the nicknames you give them, together with sound, accessibility and control preferences. This information is used to save and restore your game and apply your settings.',
      'This information is stored in the app’s local storage. The game does not send it to us or operate a developer-hosted cloud save service. You do not need to provide your real name or other personal information to play. Please avoid putting personal information into resident nicknames.',
    ]},
    {title:'Accounts, advertising and tracking',paragraphs:[
      'Petriverse does not create user accounts, display advertisements, offer in-app purchases, or include developer-operated analytics or tracking. The game does not collect or share personal information with us, advertising networks or data brokers.',
      'The game does not request access to your microphone, camera, contacts or location. Its artwork, music and narration are included with the app.',
    ]},
    {title:'Device backups and platform services',paragraphs:[
      'Your operating system may back up or transfer local app data according to your device settings. Android backup is enabled in this app. A backup may include saved progress, resident nicknames and preferences, and restoring a device or reinstalling the app may restore that information.',
      'Apple, Google and their app stores may separately process account, installation, diagnostic or testing feedback information under their own policies and your settings. The developer may receive feedback or diagnostic reports you choose to share through the store or a testing service. These platform services are separate from the game’s local save system.',
    ]},
    {title:'Retention and deletion',paragraphs:[
      'Local game information remains on your device until it is replaced or deleted. Starting a new journey replaces the current journey but keeps discoveries and Home Pond records. Restore defaults changes settings; it does not delete all game information.',
      'To remove local game information, clear the app’s storage in Android settings or delete the app and its data through your device settings. Offloading an app may retain its data. Device backups may retain copies, so manage or delete those backups separately through your Apple or Google account and device settings if you do not want the information restored.',
      'If you contact us, we use the information you provide to answer your request and retain it only as needed to handle that request or meet applicable obligations. You may use the contact method below to request deletion of correspondence we hold, subject to any retention required by law.',
    ]},
    {title:'Security',paragraphs:[
      'The game uses the operating system’s app storage protections. We do not upload local saves to a server operated by us. Protect your device and any backup account, especially if you choose to enter personal information into a nickname. No storage system or method of communication can be guaranteed completely secure.',
    ]},
    {title:'Children',paragraphs:[
      'The same offline data handling applies to all players. We do not knowingly collect personal information from children through the game. If a child sends personal information to us in a support request, a parent or guardian can contact us to request its deletion.',
    ]},
    {title:'Policy changes',paragraphs:[
      'We may update this policy when the game or its data handling changes. The effective date above identifies this version. Material changes will be reflected in the policy provided with the app and in its store information as appropriate.',
    ]},
    {title:'Contact',paragraphs:[
      'For privacy questions or requests, contact Henri Hubert / AI Engineer Hub through the contact page below. Opening that page leaves the game and uses your browser; the website’s own privacy policy then applies.',
    ]},
  ],
} as const;
