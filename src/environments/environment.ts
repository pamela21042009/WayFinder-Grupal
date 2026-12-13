// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

export const environment = {
  production: false,
  // Use the project's HTTPS URL and publishable/legacy anon key here.
  // These values are public client configuration; never put a secret/service_role key here.
  supabaseUrl: 'https://xirktmyrdkahmrbhfzto.supabase.co',
  supabasePublishableKey: 'sb_publishable_GGR10iYJFiSPWDIO-PU7DA_f2j0mxCa',
  turnstileSiteKey: '0x4AAAAAAGmediKpakFTs4vx',
  // Set this to the public HTTPS domain before building the native app.
  publicAppUrl: '',
};

/*
 * For easier debugging in development mode, you can import the following file
 * to ignore zone related error stack frames such as `zone.run`, `zoneDelegate.invokeTask`.
 *
 * This import should be commented out in production mode because it will have a negative impact
 * on performance if an error is thrown.
 */
// import 'zone.js/plugins/zone-error';  // Included with Angular CLI.
