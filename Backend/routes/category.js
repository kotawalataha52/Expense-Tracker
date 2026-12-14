import { Router } from "express";
import { verifyJWT } from "../middlewares/authMiddleware.js";
import {
    createCategory,
    getCategories,
    deleteCategory,
    updateCategory,
} from "../controllers/category.controller.js";
import { validate } from "../middlewares/validate.js";
import {
    createCategorySchema,
    updateCategorySchema,
    idParamSchema,
} from "../validators/schemas.js";

const router = Router();

router.route("/").post(verifyJWT, validate(createCategorySchema), createCategory);
router.route("/").get(verifyJWT, getCategories);
router.route("/:id").delete(verifyJWT, validate(idParamSchema), deleteCategory);
router.route("/:id").put(verifyJWT, validate(updateCategorySchema), updateCategory);

export default router;
