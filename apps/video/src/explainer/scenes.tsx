/** Picks the drawing for each scene of the explainer. */
import type { ComponentType } from 'react';
import {
  AccountingScene,
  ContactsScene,
  CrmScene,
  InventoryScene,
  IntroScene,
  MessScene,
  PurchaseScene,
  SalesScene,
  SetupScene,
  TogetherScene,
  type SceneProps,
} from './scenes-a';
import {
  AiScene,
  EndScene,
  ExHomeScene,
  ExIntroScene,
  ExMakeScene,
  ExOrderScene,
  ExShipScene,
  HomeScene,
  ManufacturingScene,
  PosScene,
  SafeScene,
  TeamScene,
  WebsiteScene,
} from './scenes-b';
import { SCENES, beatFrames, doneAt, speakAt, type Scene } from './story';

const VIEWS: Record<Scene['key'], ComponentType<SceneProps>> = {
  intro: IntroScene,
  mess: MessScene,
  together: TogetherScene,
  setup: SetupScene,
  contacts: ContactsScene,
  crm: CrmScene,
  sales: SalesScene,
  inventory: InventoryScene,
  purchase: PurchaseScene,
  accounting: AccountingScene,
  pos: PosScene,
  manufacturing: ManufacturingScene,
  team: TeamScene,
  website: WebsiteScene,
  home: HomeScene,
  ai: AiScene,
  safe: SafeScene,
  exIntro: ExIntroScene,
  exOrder: ExOrderScene,
  exMake: ExMakeScene,
  exShip: ExShipScene,
  exHome: ExHomeScene,
  end: EndScene,
};

export function ExplainerScene({ index }: { index: number }) {
  const scene = SCENES[index];
  const View = VIEWS[scene.key];
  return (
    <View
      b={beatFrames(index)}
      speak={speakAt(index)}
      done={scene.done ? doneAt(index) : -1000}
      label={scene.done?.label ?? ''}
    />
  );
}
