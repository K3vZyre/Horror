// ===== SETUP =====
const canvas = document.getElementById("renderCanvas");
const engine = new BABYLON.Engine(canvas, true);

const createScene = () => {
    const scene = new BABYLON.Scene(engine);
    scene.clearColor = new BABYLON.Color3(0.02, 0.02, 0.02);

    // Camera
    const camera = new BABYLON.UniversalCamera("camera", new BABYLON.Vector3(0, 2, -10), scene);
    camera.attachControl(canvas, true);

    // Ambient light
    const light = new BABYLON.HemisphericLight("light", new BABYLON.Vector3(0, 1, 0), scene);
    light.intensity = 0.2;

    // Ground
    BABYLON.MeshBuilder.CreateGround("ground", { width: 50, height: 50 }, scene);

    // ===== FLASHLIGHT =====
    const flashlight = new BABYLON.SpotLight("flashlight", camera.position, camera.getForwardRay().direction, Math.PI / 3, 2, scene);
    flashlight.intensity = 3;
    scene.onBeforeRenderObservable.add(() => {
        flashlight.position = camera.position;
        flashlight.direction = camera.getForwardRay().direction;
    });

    // ===== PLAYER MODEL =====
    let playerMesh = null;
    BABYLON.SceneLoader.ImportMesh("", "assets/models/", "player.glb", scene, (meshes) => {
        playerMesh = meshes[0];
        playerMesh.scaling = new BABYLON.Vector3(1, 1, 1);
        playerMesh.position = new BABYLON.Vector3(0, 0, -10);
    });

    // ===== INPUT HANDLING =====
    const inputMap = {};
    scene.actionManager = new BABYLON.ActionManager(scene);

    scene.actionManager.registerAction(new BABYLON.ExecuteCodeAction(BABYLON.ActionManager.OnKeyDownTrigger, (evt) => {
        inputMap[evt.sourceEvent.key] = true;
    }));
    scene.actionManager.registerAction(new BABYLON.ExecuteCodeAction(BABYLON.ActionManager.OnKeyUpTrigger, (evt) => {
        inputMap[evt.sourceEvent.key] = false;
    }));

    // ===== STAMINA =====
    let stamina = 100, maxStamina = 100;
    let staminaDrain = 0.3, staminaRegen = 0.2;
    let isSprinting = false;

    // ===== FEAR =====
    let fear = 0, maxFear = 100;

    // ===== WATCHER =====
    let watcherMesh = null;
    BABYLON.SceneLoader.ImportMesh("", "assets/models/", "slasher.glb", scene, (meshes) => {
        playerMesh = meshes[0];
        playerMesh.scaling = new BABYLON.Vector3(1, 1, 1);
        playerMesh.position = new BABYLON.Vector3(0, 0, -10);
    });

    // Patrol AI
    let watcherState = "patrol";
    let patrolPoints = [
        new BABYLON.Vector3(10, 1, 10),
        new BABYLON.Vector3(-10, 1, 10),
        new BABYLON.Vector3(-10, 1, -10),
        new BABYLON.Vector3(10, 1, -10)
    ];
    let currentPatrol = 0;

    // ===== QUEST ITEM =====
    const questItem = BABYLON.MeshBuilder.CreateBox("fuse", { size: 1 }, scene);
    questItem.position = new BABYLON.Vector3(5, 1, 5);
    questItem.material = new BABYLON.StandardMaterial("questMat", scene);
    questItem.material.emissiveColor = new BABYLON.Color3(0, 1, 0);

    questItem.actionManager = new BABYLON.ActionManager(scene);
    questItem.actionManager.registerAction(
        new BABYLON.ExecuteCodeAction(BABYLON.ActionManager.OnPickTrigger, () => {
            console.log("You picked up a fuse!");
            questItem.dispose();
        })
    );

    // ===== MAIN GAME LOOP =====
    scene.onBeforeRenderObservable.add(() => {
        if (!playerMesh) return; // wait until model is loaded

        // ----- PLAYER MOVEMENT -----
        let speed = isSprinting ? 0.2 : 0.1;

        if (inputMap["Shift"] && stamina > 0) {
            isSprinting = true;
            stamina -= staminaDrain;
        } else {
            isSprinting = false;
            stamina += staminaRegen;
        }

        stamina = Math.max(0, Math.min(maxStamina, stamina));

        // Movement directions
        let forward = camera.getDirection(BABYLON.Axis.Z);
        let right = camera.getDirection(BABYLON.Axis.X);

        if (inputMap["w"]) playerMesh.moveWithCollisions(forward.scale(speed));
        if (inputMap["s"]) playerMesh.moveWithCollisions(forward.scale(-speed));
        if (inputMap["a"]) playerMesh.moveWithCollisions(right.scale(-speed));
        if (inputMap["d"]) playerMesh.moveWithCollisions(right.scale(speed));

        // Camera follows player head
        camera.position = playerMesh.position.add(new BABYLON.Vector3(0, 2, 0));
        playerMesh.rotation.y = camera.rotation.y;

        // ----- WATCHER AI -----
        const distance = BABYLON.Vector3.Distance(camera.position, watcher.position);

        switch (watcherState) {
            case "patrol":
                let target = patrolPoints[currentPatrol];
                let dir = target.subtract(watcher.position).normalize();
                watcher.position.addInPlace(dir.scale(0.02));

                if (BABYLON.Vector3.Distance(watcher.position, target) < 1) {
                    currentPatrol = (currentPatrol + 1) % patrolPoints.length;
                }

                if (distance < 12) watcherState = "chase";
                break;

            case "chase":
                let chaseDir = camera.position.subtract(watcher.position).normalize();
                watcher.position.addInPlace(chaseDir.scale(0.05));

                if (distance > 15) watcherState = "search";
                break;

            case "search":
                watcher.rotation.y += 0.02;
                if (!watcher.searchTimer) watcher.searchTimer = Date.now();

                if (Date.now() - watcher.searchTimer > 3000) {
                    watcher.searchTimer = null;
                    watcherState = "patrol";
                }

                if (distance < 12) {
                    watcherState = "chase";
                    watcher.searchTimer = null;
                }
                break;
        }

        // Glow feedback
        if (watcherState === "chase") {
            watcher.material.emissiveColor = new BABYLON.Color3(1, 0, 0);
        } else if (watcherState === "search") {
            watcher.material.emissiveColor = new BABYLON.Color3(1, 0.5, 0);
        } else {
            watcher.material.emissiveColor = new BABYLON.Color3(0.5, 0, 0);
        }

        // ----- FEAR SYSTEM -----
        if (distance < 10) fear += 0.5;
        else fear -= 0.2;

        fear = Math.max(0, Math.min(maxFear, fear));

        if (fear > 70) {
            camera.rotation.y += (Math.random() - 0.5) * 0.01;
            camera.rotation.x += (Math.random() - 0.5) * 0.005;
        }

        if (fear > 50 && !scene.heartbeat) {
            scene.heartbeat = new BABYLON.Sound("heartbeat", "assets/sounds/heartbeat.mp3", scene, null, { loop: true, autoplay: true });
        }
        if (fear <= 50 && scene.heartbeat) {
            scene.heartbeat.stop();
            scene.heartbeat = null;
        }

        // ----- UPDATE UI -----
        document.getElementById("stamina-fill").style.width = (stamina / maxStamina * 100) + "%";
        document.getElementById("fear-fill").style.width = (fear / maxFear * 100) + "%";
    });

    return scene;
};

// ===== RUN GAME =====
const scene = createScene();
engine.runRenderLoop(() => scene.render());
window.addEventListener("resize", () => engine.resize());
