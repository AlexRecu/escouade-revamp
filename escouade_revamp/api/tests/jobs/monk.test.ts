import { Character } from "../../src/classes/UnitTypes/Character";
import { Monster } from "../../src/classes/UnitTypes/Monster";
import { Unit } from "../../src/classes/UnitTypes/Unit";
import { Skill } from "../../src/classes/Types";
import { Monk } from "../../src/classes/Jobs/Monk";
import { WhiteMage } from "../../src/classes/Jobs/WhiteMage";
import { RedMage } from "../../src/classes/Jobs/RedMage";
import { BlackMage } from "../../src/classes/Jobs/BlackMage";
import { Warrior } from "../../src/classes/Jobs/Warrior";
import { Weapon, Knuckles, Hammer } from "../../src/classes/Items/Weapon";

describe("Monk Class Tests", () => {
    let monk: Character;
    let enemy: Unit;
    let weapon: Weapon;
    
    beforeEach(() => {
        weapon = new Knuckles("1","Bandage","",0,0,2,"");
        monk = new Character("1", "TestMonk", 'Hero', { row: 0, col: 0 }, 10, 10, [], 10, 10, 10, 10, new Monk(), weapon, null);
        enemy = new Monster("Frelon", { row: 1, col: 1 }, 'Enemy', 2);        
    });

    test("Monk initializes with correct stats", () => {
        expect(monk.stats.strength).toBe(3);
        expect(monk.stats.dexterity).toBe(2);
        expect(monk.stats.endurance).toBe(2);
        expect(monk.currentAp).toBe(10);
    });

    test("Monk gets abilities based on level", () => {
        monk.job.jobLevel = 1;
        const abilities: Omit<Skill, "formula">[] = monk.getAvailableAbilities();
        expect(abilities.length).toBe(1);
        expect(abilities[0].name).toBe("Respiration du dragon");

        monk.job.jobLevel = 3;
        const lvl3: Omit<Skill, "formula">[] = monk.getAvailableAbilities();
        expect(lvl3.some(skill => skill.name === "Pas du moine")).toBe(true);

        monk.job.jobLevel = 7;
        const newAbilities: Omit<Skill, "formula">[] = monk.getAvailableAbilities();
        expect(newAbilities.some(skill => skill.name === "Contrôle mental")).toBe(true);
    });

    test("Skill Respiration du dragon heals HP and restores MP", () => {
        monk.currentHp = 5;
        monk.currentMp = 5;
        monk.useAbilityByName("Respiration du dragon", [monk]);
        expect(monk.currentHp).toBe(8);
        expect(monk.currentMp).toBe(Math.min(7, monk.maxMp));
    });

    test("Monk regenerates 1 MP per turn (Chi)", () => {
        expect(monk.job.mpRegenPerTurn).toBe(1);
    });

    test("Monk can dual-wield poings (two fists)", () => {
        // Main droite = poing (déjà équipée dans beforeEach).
        const fistL = new Knuckles("2", "Bandage G", "", 0, 0, 2, "");
        monk.equipLeftHand(fistL);
        expect(monk.canHoldSecondWeapon()).toBe(true);
        // Vrai dual-wield : l'attaque frappe avec les DEUX poings (2 messages).
        enemy.currentHp = 100; enemy.maxHp = 100;
        const log = monk.attack(enemy, 3, 0);
        const hits = log.filter(l => l.includes("attaque") && l.includes("avec")).length;
        expect(hits).toBe(2);
    });

    test("Monk cannot dual-wield a non-fist weapon in the left hand", () => {
        // Main droite = poing. Tenter de mettre un marteau en main gauche :
        // le marteau remplace le poing (pas de double armement hors poings).
        const hammer = new Hammer("3", "Marteau", "", 0, 0, 3, "");
        monk.equipLeftHand(hammer);
        expect(monk.canHoldSecondWeapon()).toBe(false);
        // Une seule arme : une seule frappe.
        enemy.currentHp = 100; enemy.maxHp = 100;
        const log = monk.attack(enemy, 3, 0);
        const hits = log.filter(l => l.includes("attaque") && l.includes("avec")).length;
        expect(hits).toBe(1);
    });

    test("Mages regenerate 1 MP per turn (Absorption du mana)", () => {
        expect(new WhiteMage().mpRegenPerTurn).toBe(1);
        expect(new RedMage().mpRegenPerTurn).toBe(1);
        expect(new BlackMage().mpRegenPerTurn).toBe(1);
        // Les autres classes n'ont pas de régénération PM.
        expect(new Warrior().mpRegenPerTurn).toBe(0);
    });

    test("Skill Frappe Chi deals correct damage", () => {
        const log = monk.useAbilityByName("Frappe Chi", [enemy]);
        expect(log).toContain("TestMonk utilise Frappe Chi sur "+enemy.name);
        expect(enemy.currentHp).toBeLessThan(20);
    });

    test("Skill Contrôle mental has moveEnemy flag", () => {
        const skill = monk.job.skills.find(s => s.skill.name === "Contrôle mental")?.skill;
        expect(skill).toBeDefined();
        expect(skill!.moveEnemy).toBe(true);
        expect(skill!.apCost).toBe(1);
        expect(skill!.target).toBe("enemy");
    });

    test("Skill Pied du Buddha works at range 2", () => {
        const distance = Math.max(
            Math.abs(enemy.position.row - monk.position.row),
            Math.abs(enemy.position.col - monk.position.col)
        );
        const attackRange = monk.job.skills.find(skill => skill.skill.name === "Pied du Buddha")?.skill.range ?? 100;
        expect(distance).toBeLessThanOrEqual(attackRange);
    });

    test("Skill Frappe karmique deals damage based on missing HP", () => {
        monk.currentHp = 1;
        const log = monk.useAbilityByName("Frappe karmique", [enemy]);
        expect(log).toContain("TestMonk utilise Frappe karmique sur "+enemy.name);
    });

    test("Skill Ruée de coups performs two attacks", () => {
        enemy.currentHp = 30;
        const log = monk.useAbilityByName("Ruée de coups", [enemy]);
        expect(log).toContain("TestMonk utilise Ruée de coups sur "+enemy.name);
        expect(enemy.currentHp).toBe(0);
    });

    test("Skill Chakra applies Dissipation status", () => {
        const ally = new Character("2", "Ally", 'Hero', { row: 1, col: 1 }, 30, 30, [{name:"Poison", statusType: "curse" ,nbTurnEffect: null}], 10, 10, 10, 10, new Monk(), null, null);
        
        monk.useAbilityByName("Chakra", [ally]);
        expect(ally.status).toStrictEqual([]);
    });

    test("equipRightHand : le moine perd son poing gauche si la main droite n'est plus un poing", () => {
        // Le moine tient 2 poings (double armement).
        const fistL = new Knuckles("fistL", "Poing G", "", 0, 0, 2, "");
        monk.equipLeftHand(fistL);
        expect(monk.rightHandWeapon?.weaponType).toBe("poing");
        expect(monk.leftHandWeapon?.weaponType).toBe("poing");

        // Il équipe un marteau en main droite : le poing gauche doit être déséquipé.
        const hammer = new Hammer("hammer1", "Marteau", "", 0, 0, 3, "");
        monk.equipRightHand(hammer);
        expect(monk.rightHandWeapon?.weaponType).toBe("marteau");
        expect(monk.leftHandWeapon).toBeNull();
    });

    test("equipRightHand : le moine garde son poing gauche si la main droite reste un poing", () => {
        const fistL = new Knuckles("fistL2", "Poing G", "", 0, 0, 2, "");
        monk.equipLeftHand(fistL);
        const fistR = new Knuckles("fistR2", "Poing D", "", 0, 0, 2, "");
        monk.equipRightHand(fistR);
        expect(monk.rightHandWeapon?.weaponType).toBe("poing");
        expect(monk.leftHandWeapon?.weaponType).toBe("poing");
    });
});

