import express from "express";
import {
  getDsaCompanies,
  getDsaGrouped,
  getDsaAll,
  getDsaQuestions,
  getSystemDesignQuestions,
  getFrontendQuestions,
  getRoadmap,
} from "../controllers/questionsController.js";

const router = express.Router();

router.get("/dsa/companies", getDsaCompanies);
router.get("/dsa/grouped", getDsaGrouped);
router.get("/dsa/all", getDsaAll);
router.get("/dsa", getDsaQuestions);
router.get("/system-design", getSystemDesignQuestions);
router.get("/frontend", getFrontendQuestions);
router.get("/roadmap", getRoadmap);

export default router;
