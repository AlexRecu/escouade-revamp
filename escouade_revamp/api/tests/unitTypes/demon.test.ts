import { Demon } from "../../src/classes/UnitTypes/Demon";
import spellData from "../../src/config/spells_data.json";
import { Spell } from "../../src/classes/Types";
import { Character } from "../../src/classes/UnitTypes/Character";
import { Warrior } from "../../src/classes/Jobs/Warrior";

describe("Demon Class", () => {
    let demon: Demon;
    let target: Character;
    let target2: Character;
    let ally: Character;
    
    beforeEach(() => {
        demon = new Demon("Mateus, le Corrompu", "Hero", { row: 0, col: 0 });
        ally = new Character("Hero_1", "Paladin", "Hero", { row: 1, col: 1 }, new Warrior(), [], null,null,[]);
        ally.job.jobLevel = 20;
        ally.evolveJob("Paladin");
        ally.currentHp=1;

        target = new Character("Hero_2", "Dark Knight", "Enemy", { row: 6, col: 1 }, new Warrior(), [], null,null,[]);
        target.job.jobLevel = 20;
        target.evolveJob("Chevalier Noir");
        target2 = new Character("Hero_3", "Dark Warrior", "Enemy", { row: 6, col: 2 }, new Warrior(), [], null,null,[]);

    });

    test("should create a Demon with correct stats", () => {
        expect(demon.name).toBe("Mateus, le Corrompu");
        expect(demon.stats.strength).toBe(3);
        expect(demon.stats.endurance).toBe(6);
        expect(demon.stats.intelligence).toBe(6);
        expect(demon.actions).toEqual([
            "Congélation",
            "Attaque",
            "Soin +",
            "Glacier X",
            "Onde glacière"
        ]);
    });

    test("should execute actions in order", () => {
        let result = demon.act([target, ally, target2]);
        expect(result[0]).toContain("Mateus, le Corrompu exécute : Congélation");
        expect(demon.currentTurn).toBe(1);
        // Sort **mono-cible** : le démon (type "Hero") cible l'unité du camp
        // adverse la plus proche = le Dark Knight (Enemy). Dégâts pleins (72).
        expect(result).toContain(target.name+" perd 72PV");
        expect(target.currentHp).toBe(0);
        result = demon.act([target, ally, target2]);
        expect(result[0]).toContain("Mateus, le Corrompu exécute : Attaque");
        expect(demon.currentTurn).toBe(2);
        result = demon.act([target, ally, target2]);
        expect(result[0]).toContain("Mateus, le Corrompu exécute : Soin +");
        expect(demon.currentTurn).toBe(3);
        expect(ally.currentHp).toBe(13); // Soin + = 12 PV (1 + 12 = 13)
    });

    test("should take damage and reduce endurance", () => {
        let log: string[] = [];
        const isAlive = demon.takeDamage(log);
        
        expect(isAlive).toBe(true);
        expect(demon.stats.endurance).toBe(5);
        expect(log).toContain("Mateus, le Corrompu perd 1 point d'endurance ! Endurance restante : 5");
    });

    test("should disappear when endurance reaches 0", () => {
        let log: string[] = [];
        demon.stats.endurance = 1;
        const isAlive = demon.takeDamage(log);
        
        expect(isAlive).toBe(false);
        expect(log).toContain("Mateus, le Corrompu disparaît !");
    });

    test("should use spell correctly", () => {
        const spell = spellData.find(s => s.name === "Glacier X") as Spell;
        if (!spell) throw new Error("demon.test('should use spell correctly') : Spell not found");

        let result = demon.useSpell(spell, target, 6);
        
        expect(target.currentHp).toBe(0);
    });

    describe("démon de zone (type Enemy) — ciblage du camp adverse", () => {
        // Hashmal : démon de zone (type "Enemy"), strength 5, endurance 5,
        // actions [Rocher, Attaque, Séisme, Colère de Gaïa].
        let zoneDemon: Demon;
        let hero1: Character;
        let hero2: Character;
        let foe: Character;

        beforeEach(() => {
            zoneDemon = new Demon("Hashmal, le Grand Ordonnateur", "Enemy", { row: 0, col: 0 });
            // Deux héros (camp adverse du démon de zone) avec beaucoup de PV.
            hero1 = new Character("H1", "Paladin", "Hero", { row: 1, col: 1 }, new Warrior(), [], null, null, []);
            hero1.currentHp = 1000; hero1.maxHp = 1000;
            hero2 = new Character("H2", "Paladin", "Hero", { row: 1, col: 2 }, new Warrior(), [], null, null, []);
            hero2.currentHp = 1000; hero2.maxHp = 1000;
            // Un allié du démon (autre Enemy) : ne doit PAS être ciblé.
            foe = new Character("F1", "Dark Knight", "Enemy", { row: 0, col: 1 }, new Warrior(), [], null, null, []);
            foe.currentHp = 1000; foe.maxHp = 1000;
        });

        test("cible les héros (Hero) et non un autre ennemi (Enemy)", () => {
            const before = [hero1.currentHp, hero2.currentHp, foe.currentHp];
            const result = zoneDemon.act([hero1, hero2, foe]);
            // Rocher (1er sort, mono-cible) frappe un héros.
            expect(result[0]).toContain("exécute : Rocher");
            // L'ennemi allié (foe) n'a PAS pris de dégâts.
            expect(foe.currentHp).toBe(before[2]);
            // Au moins un héros a pris des dégâts.
            expect(hero1.currentHp + hero2.currentHp).toBeLessThan(before[0] + before[1]);
        });

        test("la dernière action est une attaque de zone (tout le camp adverse)", () => {
            // Force le démon sur sa dernière action (Colère de Gaïa, index 3).
            zoneDemon.currentTurn = zoneDemon.actions.length - 1;
            const before = [hero1.currentHp, hero2.currentHp, foe.currentHp];
            const result = zoneDemon.act([hero1, hero2, foe]);
            expect(result[0]).toContain("Colère de Gaïa");
            // Les DEUX héros prennent des dégâts (AoE).
            expect(hero1.currentHp).toBeLessThan(before[0]);
            expect(hero2.currentHp).toBeLessThan(before[1]);
            // L'ennemi allié (foe) n'est PAS touché.
            expect(foe.currentHp).toBe(before[2]);
        });
    });
});
