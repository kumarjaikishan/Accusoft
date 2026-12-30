import { createSlice } from "@reduxjs/toolkit";

const initialState = {
    mode: localStorage.getItem("theme") || "light",
    mainColor: localStorage.getItem("mainColor") || "#334155",
    uiStyle: localStorage.getItem("uiStyle") || "classic",
};

const themeSlice = createSlice({
    name: "theme",
    initialState,
    reducers: {
        toggleTheme: (state) => {
            state.mode = state.mode === "light" ? "dark" : "light";
            localStorage.setItem("theme", state.mode);
        },
        setTheme: (state, action) => {
            state.mode = action.payload;
            localStorage.setItem("theme", state.mode);
        },
        setMainColor: (state, action) => {
            state.mainColor = action.payload;
            localStorage.setItem("mainColor", state.mainColor);
        },
        setUiStyle: (state, action) => {
            const allowed = ["classic", "neumorphism", "claymorphism"];
            state.uiStyle = allowed.includes(action.payload) ? action.payload : "classic";
            localStorage.setItem("uiStyle", state.uiStyle);
        }
    }
});

export const { toggleTheme, setTheme, setMainColor, setUiStyle } = themeSlice.actions;
export default themeSlice.reducer;