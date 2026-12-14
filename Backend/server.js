import "./config/env.js";
import { connectionDB } from "./config/db.js";
import app from "./app.js";

const port = process.env.PORT || 3000;

connectionDB()
    .then(() => {
        app.listen(port, () => {
            console.log(`Server is running at port : ${port}`);
        });
    })
    .catch((err) => {
        console.log("Mongo DB connection Failed!! : ", err);
    });
