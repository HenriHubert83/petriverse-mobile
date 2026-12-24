import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JourneySession,type JourneySnapshot} from '../src/campaign/journeySession';
import {SaveCoordinator} from '../src/mobile/saveCoordinator';
import {JourneyRecoveryRepository} from '../src/storage/journeyRecoveryRepository';
import {SaveRepository,type KeyValueStorage} from '../src/storage/saveRepository';
import {createJourneyProfile,observeJourney,parseJourneyProfile,type JourneyProfile} from '../src/storage/journeyProfile';

class Storage implements KeyValueStorage {
  values=new Map<string,string>();writes:string[]=[];failProfile=false;
  async getItem(key:string){return this.values.get(key)??null;}
  async setItem(key:string,value:string){
    if(this.failProfile&&key.startsWith('profile'))throw new Error('Profile write interrupted');
    this.values.set(key,value);this.writes.push(key);
  }
  async removeItem(key:string){this.values.delete(key);}
}
const profileStore=(storage:Storage)=>new SaveRepository(storage,'profile',parseJourneyProfile);
function coordinator(storage:Storage){
  return new SaveCoordinator<JourneySession,JourneySnapshot,JourneyProfile>({
    journey:new JourneyRecoveryRepository(storage,'journey'),profile:profileStore(storage),
    createSession:profile=>new JourneySession(199,{knownSpecies:profile.discovered}),
    capture:session=>session.snapshot(),restore:JourneySession.restore,
    createProfile:createJourneyProfile,observeProfile:observeJourney,finished:session=>session.finished,
    pause:session=>{if(session.current.state==='active')session.current.togglePause();},
  });
}
function complete(session:JourneySession){
  const run=session.current;session.begin();run.lesson.stepIndex=run.stageIndex===0?4:-1;
  run.harvest.nourishment=run.harvest.spec.food;run.harvest.rescued=20;run.harvest.purified=20;run.harvest.defended=20;
  if(run.harvest.passage){for(const body of run.enemies)if(body.story==='escort')body.age=20;run.step(0);}
  run.harvest.visited=[0,1,2,3,4,5,6,7];run.harvest.huntersCaptured=20;run.bossDefeated=run.harvest.spec.mode==='boss';
  run.harvest.checkCompletion(run);session.observeCompletion();session.update(3);
  for(let i=0;i<600&&!session.progressionReady;i++)session.update(1/60);
  assert.equal(session.progressionReady,true);assert.equal(run.state,'complete');
}
async function interruptedCompletion(){
  const storage=new Storage(),session=new JourneySession(73);let profile=createJourneyProfile();
  for(let i=0;i<14;i++){
    complete(session);profile=observeJourney(profile,session);assert.equal(session.chooseEvolution('continue'),true);
  }
  profile=observeJourney(profile,session);
  await profileStore(storage).save(profile);
  await new JourneyRecoveryRepository(storage,'journey').replace(session.snapshot());
  const original=coordinator(storage);await original.load();complete(original.session!);
  storage.failProfile=true;assert.equal(await original.save(),true);
  assert.equal(original.profile.victories,1);assert.equal(original.profile.clearedEncounters.length,15);
  const durable=await profileStore(storage).load();assert.equal(durable.status,'ready');
  if(durable.status==='ready')assert.equal(durable.value.victories,0);
  return {storage,original};
}

test('startup restores completion records from the saved journey before New Journey replaces it',async()=>{
  const {storage}=await interruptedCompletion();storage.failProfile=false;
  const resumed=coordinator(storage);await resumed.load();
  assert.equal(resumed.session!.finished,true);assert.equal(resumed.profile.victories,1);
  assert.equal(resumed.profile.clearedEncounters.length,15);assert.equal(resumed.profile.deepestDish,3);
  assert.equal(resumed.profileError,'');
  const persisted=await profileStore(storage).load();assert.equal(persisted.status,'ready');
  if(persisted.status==='ready')assert.equal(persisted.value.victories,1);
  assert.equal(await resumed.startNew(),true);
  const reopened=coordinator(storage);await reopened.load();
  assert.equal(reopened.session!.finished,false);assert.equal(reopened.profile.victories,1);
  assert.equal(reopened.profile.clearedEncounters.length,15);assert.equal(reopened.profile.deepestDish,3);
});

test('failed startup reconciliation keeps the completed journey durable until Retry profile succeeds',async()=>{
  const {storage}=await interruptedCompletion(),resumed=coordinator(storage);await resumed.load();
  const previous=resumed.session,journeyData=[...storage.values].filter(([key])=>key.startsWith('journey'));
  assert.equal(resumed.profile.victories,1);assert.match(resumed.profileError,/could not be saved/);
  assert.equal(resumed.canContinue,true);assert.equal(await resumed.startNew(),false);
  assert.strictEqual(resumed.session,previous);assert.match(resumed.error,/previous journey is still available/);
  assert.deepEqual([...storage.values].filter(([key])=>key.startsWith('journey')),journeyData);
  const reopened=coordinator(storage);await reopened.load();assert.equal(reopened.session!.finished,true);
  storage.failProfile=false;await reopened.retryProfile();assert.equal(reopened.profileError,'');
  assert.equal(await reopened.startNew(),true);
  const final=coordinator(storage);await final.load();assert.equal(final.profile.victories,1);
  assert.equal(final.profile.clearedEncounters.length,15);
});

test('already reconciled profiles are not rewritten during startup',async()=>{
  const {storage}=await interruptedCompletion();storage.failProfile=false;
  await coordinator(storage).load();storage.writes=[];
  const reopened=coordinator(storage);await reopened.load();
  assert.equal(reopened.profile.victories,1);assert.deepEqual(storage.writes,[]);
});

test('future profiles remain read-only and cannot cause the last recoverable journey to be replaced',async()=>{
  const {storage}=await interruptedCompletion();storage.failProfile=false;
  const currentProfile=storage.values.get('profile')!,future=JSON.parse(currentProfile);future.data.version=2;
  storage.values.set('profile',JSON.stringify(future));const before=new Map(storage.values);
  const resumed=coordinator(storage);await resumed.load();
  assert.equal(resumed.canEditProfile,false);assert.equal(resumed.canContinue,true);
  assert.equal(await resumed.startNew(),false);assert.deepEqual(storage.values,before);
  assert.match(resumed.profileError,/newer version/);assert.match(resumed.error,/previous journey is still available/);
  storage.values.set('profile',currentProfile);await resumed.retryProfile();
  assert.equal(resumed.canEditProfile,true);assert.equal(resumed.profile.victories,1);
  assert.equal(await resumed.startNew(),true);
});
