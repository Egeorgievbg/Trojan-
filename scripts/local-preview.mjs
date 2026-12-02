// Run only on a development workstation after npm ci and npm run build.
import {fileURLToPath} from 'node:url';
import {startFixtureHTTP} from '../tests/fixture-http.mjs';
import {eventOSFixture} from '../tests/event-os-fixture.mjs';
if(!process.execArgv.includes('--experimental-test-module-mocks'))throw Error('Use npm run preview:local');
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const s=await startFixtureHTTP({root,initialize:eventOSFixture,port:0});
console.log('SYNTHETIC LOCAL QA ONLY: '+s.origin);
console.log('Organizer (one-time local entry): '+s.adminURL);
for(const [home,invite] of Object.entries(s.fixture.invites))console.log(home+': '+s.origin+'/#invite='+home+'.'+invite);
console.log('After guest login open '+s.origin+'/#event. Use separate browser profiles for different families. Ctrl+C discards the in-memory fixture.');
const stop=async()=>{await s.close();process.exitCode=0;};
process.once('SIGINT',stop);process.once('SIGTERM',stop);
