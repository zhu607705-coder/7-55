// Decorative density only. Gates, rubber geometry, steering, buildings and the camera
// always run at full detail. An isolated long frame never switches the scene's look.
export class RideFxBudget {
  tier = 0;
  slow = 0;
  smooth = 0;
  sample(dt) {
    if (dt <= 0 || dt >= .25) return;
    const down = this.tier === 0 ? .024 : .038;
    const up = this.tier === 2 ? .028 : .019;
    this.slow = dt > down ? this.slow + dt : Math.max(0, this.slow - dt * 2);
    this.smooth = dt < up ? this.smooth + dt : 0;
    if (this.tier < 2 && this.slow >= 1.2) {
      this.tier++; this.slow = this.smooth = 0;
    } else if (this.tier > 0 && this.smooth >= 6) {
      this.tier--; this.slow = this.smooth = 0;
    }
  }
}
