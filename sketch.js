class LedCube {
  constructor() {
    this.rotX = 0;
    this.rotY = 0;
    this.velX = 0;
    this.velY = 0;
    this.couleurs = [
      [
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0],
      ],
      [
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0],
      ],
      [
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0],
      ],
    ];
    this.alphaLed = 240;
  }

  update() {
    background(200);
    translate(0, width / 4, 0);

    this.rotX += this.velX;
    this.rotY += this.velY;
    this.velX *= 0.95;
    this.velY *= 0.95;

    if (mouseIsPressed) {
      this.velX += (mouseY - pmouseY) * 0.1;
      this.velY -= (mouseX - pmouseX) * 0.1;
    }

    translate(0, -150);
    rotateX(radians(-this.rotX));
    rotateY(radians(270 - this.rotY));
    translate(0, 150);

    push();
    stroke(0);
    fill(10, 100, 10);
    box(300, 10, 300);
    pop();

    translate(-100, -60, -100);
    noStroke();
    for (let jjj = 0; jjj < 3; jjj++) {
      for (let jj = 0; jj < 3; jj++) {
        for (let j = 0; j < 3; j++) {
          push();
          translate(100 * jj, -100 * j, 100 * jjj);
          //console.log(this.couleurs[jjj][jj][j]>>16);
          //fill(255,0,0,200);
          fill(
            (this.couleurs[jjj][jj][j] >> 16) & 255,
            (this.couleurs[jjj][jj][j] >> 8) & 255,
            this.couleurs[jjj][jj][j] & 255,
            this.alphaLed
          );
          sphere(30);
          pop();
        }
      }
    }
  }

  rgb2encodage(r, g, b) {
    let encodage = (r << 16) | (g << 8) | b;
    return encodage;
  }

  led(x, y, z, couleur) {
    if (x > 2 || x < 0 || y > 2 || y < 0 || z > 2 || z < 0) return;

    this.couleurs[z][y][x] = couleur;
  }
}

class Patterns {
  constructor(cube) {
    this.str_state = 0;
    this.str_lock = true;
    this.LastSelection = 0;
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.NeedReset = false;
    this.cube = cube;
    this.rot_state = 1;
    this.rot_lock = true;
    this.rot_col1 = [0, 0, 0, 0];
    this.rot_col2 = [0, 0, 0, 0];
    this.ale_lock = true;
  }

  ResetCouleurs() {
    for (this.z = 0; this.z < 3; this.z++) {
      for (this.x = 0; this.x < 3; this.x++) {
        for (this.y = 0; this.y < 3; this.y++) {
          this.cube.led(this.z, this.x, this.y, 0x333333);
        }
      }
    }
  }
  /****************************************GetPatterns********************************************/
  GetPatterns(selection) {
    if (this.NeedReset) {
      this.ResetCouleurs();
      this.NeedReset = false;
    }

    switch (selection) {
      case "1":
        this.ArcEnCiel();
        break;
      case "2":
        this.cube.led(0, 0, 0, 0xf59f00); //hexadécimal: peut être vu comme 0-255(R),0-255(G),0-255(B)
        break;
      case "3":
        this.Temps();
        break;
      case "4":
        this.Aleatoire();
        break;
      case "5":
        this.AleatoireCouleur(round(random(pow(2, 24))));
        break;
      case "6":
        this.Strates(1);
        break;
      case "7":
        this.RotationMilieu();
        break;
      default:
        this.ResetCouleurs();
        break;
    }

    if (this.LastSelection != selection) {
      this.NeedReset = true;
    }
    this.LastSelection = selection;
  }

  /************************************Aleatoire********************************************/

  Aleatoire() {
    if (frameCount % 10 == 0) this.ale_lock = false;

    if (!this.ale_lock) {
      this.ale_lock = true;
      for (this.z = 0; this.z < 3; this.z++)
        for (this.x = 0; this.x < 3; this.x++)
          for (this.y = 0; this.y < 3; this.y++)
            this.cube.led(this.z, this.x, this.y, round(random(pow(2, 24))));
    }
  }

  /************************************ArcEnCiel********************************************/
  ArcEnCiel() {
    for (this.z = 0; this.z < 3; this.z++)
      for (this.x = 0; this.x < 3; this.x++)
        for (this.y = 0; this.y < 3; this.y++)
          this.cube.led(
            this.z,
            this.x,
            this.y,
            this.cube.rgb2encodage(
              this.z * 80 + 80,
              this.x * 80 + 80,
              this.y * 80 + 80
            )
          );
  }

  /************************************Temps********************************************/
  Temps() {
    for (this.z = 0; this.z < 3; this.z++)
      for (this.x = 0; this.x < 3; this.x++)
        for (this.y = 0; this.y < 3; this.y++)
          this.cube.led(
            this.z,
            this.x,
            this.y,
            this.cube.rgb2encodage(second() * 4, second() * 8, second() * 16)
          );
  }

  /************************************Strates********************************************/

  Strates(couche) {
    if (frameCount % 20 == 0) {
      this.str_lock = false;
    }

    if (!this.str_lock) {
      this.ResetCouleurs();
      this.str_lock = true;
      switch (++this.str_state) {
        case 1:
          for (this.x = 0; this.x < 3; this.x++)
            for (this.y = 0; this.y < 3; this.y++)
              this.cube.led(0, this.x, this.y, 0x0022ff);
          break;
        case 2:
          for (this.x = 0; this.x < 3; this.x++)
            for (this.y = 0; this.y < 3; this.y++)
              this.cube.led(1, this.x, this.y, 0x22ff00);
          break;
        case 3:
          this.str_state = 0;
          for (this.x = 0; this.x < 3; this.x++)
            for (this.y = 0; this.y < 3; this.y++)
              this.cube.led(2, this.x, this.y, 0xff2200);
          break;
        default:
          this.str_state = 0;
          break;
      }
    }
  }
  /************************************Rotation********************************************/

  RotationMilieu() {
    if (frameCount % 20 == 0) this.rot_lock = false;

    if (!this.rot_lock) {
      switch (++this.rot_state) {
        case 1:
          this.rot_col1[0] = 0;
          this.rot_col1[1] = 0;
          this.rot_col2[0] = 2;
          this.rot_col2[1] = 2;
          break;
        case 2:
          this.rot_col1[0] = 0;
          this.rot_col1[1] = 1;
          this.rot_col2[0] = 2;
          this.rot_col2[1] = 1;
          break;
        case 3:
          this.rot_col1[0] = 0;
          this.rot_col1[1] = 2;
          this.rot_col2[0] = 2;
          this.rot_col2[1] = 0;
          break;
        case 4:
          this.rot_col1[0] = 1;
          this.rot_col1[1] = 0;
          this.rot_col2[0] = 1;
          this.rot_col2[1] = 2;
          this.rot_state = 0;
          break;
        default:
          this.rot_state = 0;
          break;
      }

      for (this.z = 0; this.z < 3; this.z++) {
        this.cube.led(this.z, this.rot_col1[0], this.rot_col1[1], 0xf00a62);
        this.cube.led(this.z, this.rot_col2[0], this.rot_col2[1], 0xf00a62);
        this.cube.led(this.z, 1, 1, 0x00ed35);
        this.cube.led(this.z, this.rot_col1[2], this.rot_col1[3], 0x333333);
        this.cube.led(this.z, this.rot_col2[2], this.rot_col2[3], 0x333333);
      }
      this.rot_col1[2] = this.rot_col1[0];
      this.rot_col1[3] = this.rot_col1[1];
      this.rot_col2[2] = this.rot_col2[0];
      this.rot_col2[3] = this.rot_col2[1];
      this.rot_lock = true;
    }
  }

  /************************************AleatoireCouleur********************************************/

  AleatoireCouleur(couleur) {
    this.oldX = 0;
    this.oldY = 0;
    this.oldZ = 0;
    let newX;
    let newY;
    let newZ;
    if (frameCount % 20 == 0) {
      this.cube.led(this.oldX, this.oldY, this.oldZ, 0x333333);
      newX = round(random(2));
      newY = round(random(2));
      newZ = round(random(2));
      this.cube.led(newX, newY, newZ, couleur);
      this.oldX = newX;
      this.oldY = newY;
      this.oldZ = newZ;
    }
  }
  /************************************FIN********************************************/
}

let cube = new LedCube();
let patterns = new Patterns(cube);
let selection = 1;
let size = 500;

function keyPressed() {
  selection = key;
  console.log(key);
}

function setup() {
  frameRate(60);
  createCanvas(size, size, WEBGL);
  patterns.ResetCouleurs();
}

function draw() {
  patterns.GetPatterns(selection);
  cube.update();
}
