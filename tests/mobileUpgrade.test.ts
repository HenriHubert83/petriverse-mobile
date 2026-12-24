import test from 'node:test';
import assert from 'node:assert/strict';
import {JourneySession} from '../src/campaign/journeySession';
import {createJourneyProfile,observeJourney,parseJourneyProfile,toggleResidentFavorite} from '../src/storage/journeyProfile';
import {compareEvolution,evaluateEvolution} from '../src/evolution/evolutionComparison';
import {markFilmIntroduced,markFilmOffered} from '../src/cinema/discoveryOffers';
import {captionPhrases,FilmPlayback} from '../src/cinema/filmPlayback';
import {creatureFilms} from '../src/cinema/creatureFilms';
import {journalEntries} from '../src/content/journal';
import {DEFAULT_PREFERENCES,parsePreferences} from '../src/settings/preferences';
import {fitPortrait} from '../src/mobile/loopPortraitLayout';

test('skipping, completing and replaying a discovery have different journal effects',()=>{
  const base=markFilmOffered(createJourneyProfile(),['amoeba','food']);
  const skipped=markFilmIntroduced(base,'amoeba',false);
  assert.deepEqual(skipped.introducedSpecies,['amoeba']);
  assert.deepEqual(skipped.watchedSpecies,[]);
  const watched=markFilmIntroduced(skipped,'amoeba',true);
  assert.equal(markFilmIntroduced(watched,'amoeba',true),watched);
  assert.equal(markFilmIntroduced(watched,'amoeba',false),watched);
  assert.equal(markFilmIntroduced(watched,'unknown',true),watched);
  assert.deepEqual(parseJourneyProfile(JSON.parse(JSON.stringify(watched))).watchedSpecies,['amoeba']);
  const pending=journalEntries(watched.discovered,'unwatched',[],watched.watchedSpecies);
  assert.deepEqual(pending.map(e=>e.id),['food']);
  assert.ok(pending.every(e=>e.known));
  const {watchedSpecies,...old}=skipped;
  assert.deepEqual(parseJourneyProfile(old).watchedSpecies,[]);
  assert.throws(()=>parseJourneyProfile({...old,watchedSpecies:null}));
});

test('short discovery phrases preserve every word, and pause freezes the current caption',()=>{
  for(const entry of Object.values(creatureFilms)){
    const phrases=captionPhrases(entry.narration);
    assert.equal(phrases.map(p=>p.text).join(' '),entry.narration.trim().replace(/\s+/g,' '));
    assert.ok(phrases.every((p,i)=>p.text.split(' ').length<=10&&(i===0?p.start===0:p.start>phrases[i-1].start)));
  }
  const clock=new FilmPlayback('amoeba'),first=clock.caption;
  clock.tick(0);clock.hold('user',true);clock.tick(5000);assert.equal(clock.caption,first);
  clock.hold('user',false);
  for(let i=0;i<1000&&!clock.completed;i++)clock.tick(5000+i*50);
  assert.ok(clock.completed);assert.notEqual(clock.caption,first);
  assert.ok(creatureFilms.amoeba.narration.endsWith(clock.caption));
});

test('narration inherits the old effects level once and can then be muted independently',()=>{
  const {narrationVolume,...old}=DEFAULT_PREFERENCES;
  const initial=parsePreferences({...old,effectsVolume:.26});
  assert.equal(initial.narrationVolume,.26);
  assert.equal(parsePreferences({...initial,effectsVolume:0}).narrationVolume,.26);
  assert.equal(parsePreferences({...initial,narrationVolume:0}).effectsVolume,.26);
  assert.throws(()=>parsePreferences({...initial,narrationVolume:1.4}));
});

test('favorites preserve real rescue geometry, identity and page order across a reload',()=>{
  const loop={polygon:[{x:0,y:0},{x:30,y:0},{x:0,y:40}],pearl:{x:10,y:15}};
  const base=parseJourneyProfile({residents:[{token:'a',form:'spore',loop},{token:'b',form:'spore'}]});
  const edited=toggleResidentFavorite(base,'a'),restored=parseJourneyProfile(JSON.parse(JSON.stringify(edited)));
  assert.equal(base.residents[0].favorite,undefined);
  assert.equal(restored.residents[0].favorite,true);assert.deepEqual(restored.residents[0].loop,loop);
  assert.deepEqual(restored.residents.map(r=>r.token),['a','b']);
  assert.equal(toggleResidentFavorite(restored,'a').residents[0].favorite,false);
  assert.equal(toggleResidentFavorite(restored,'missing'),restored);
  assert.throws(()=>parseJourneyProfile({residents:[{token:'a',form:'spore',favorite:1}]}));
  assert.throws(()=>parseJourneyProfile({residents:[{token:'a',form:'spore',loop:{...loop,pearl:{x:29,y:39}}}]}));
  const view=fitPortrait(loop.polygon,[loop.pearl])!;
  assert.ok(view.markers[0].x>view.anchors[0].x&&view.markers[0].y>view.anchors[0].y);
  assert.equal((view.anchors[1].x-view.anchors[0].x)/(view.anchors[2].y-view.anchors[0].y),.75);
  assert.equal(fitPortrait([],[]),null);
});

test('a practice replay never duplicates residents, discoveries, unlocks, scores or victories',()=>{
  const original=new JourneySession(90210),replay=new JourneySession(original.seed,original.replayOptions());
  const restored=JourneySession.restore(JSON.parse(JSON.stringify(replay.snapshot())));
  const profile=createJourneyProfile();restored.current.seenSpecies.push('phage');
  restored.current.rescuedSpecimens.push({form:'spore',stage:0,encounter:1,story:'',rare:false,token:'a'});
  restored.current.score=888;restored.finished=true;restored.current.state='complete';
  assert.strictEqual(observeJourney(profile,restored),profile);
  assert.deepEqual(profile,createJourneyProfile());
});

test('exchange comparison removes the sixth trait before showing after values and synergies',()=>{
  const mutations=['lure','feast','grazer','residual','enzyme','filter'];
  const comparison=compareEvolution({mutations,integrity:3,maxIntegrity:3},'catalyst',true);
  assert.deepEqual(comparison.before,evaluateEvolution(mutations,comparison.sample));
  assert.deepEqual(comparison.after,evaluateEvolution([...mutations.slice(0,5),'catalyst'],comparison.sample));
  assert.doesNotMatch(comparison.synergy,/Filter Veil/);
  assert.equal(comparison.after.poison,comparison.before.poison+1);
});
