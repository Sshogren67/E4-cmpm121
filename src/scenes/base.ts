import Phaser from "phaser";

/** Shared camera transition behavior for scenes that hand off to another. */
export abstract class BaseScene extends Phaser.Scene {
  protected leaving = false;

  protected resetTransition(): void {
    this.leaving = false;
  }

  protected fadeTo(key: string, data?: object): void {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(450, 4, 2, 12);
    this.cameras.main.once("camerafadeoutcomplete", () => {
      this.scene.start(key, data);
    });
  }
}
