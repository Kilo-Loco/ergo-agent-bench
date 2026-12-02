import XCTest

final class HabitualUITests: XCTestCase {
    func testTabsAndCheckInToggle() throws {
        let app = XCUIApplication()
        app.launch()

        XCTAssertTrue(app.staticTexts["Today"].waitForExistence(timeout: 15))

        let completeButton = app.buttons["Mark Morning Run complete"]
        let incompleteButton = app.buttons["Mark Morning Run incomplete"]
        let wasCompleted = incompleteButton.exists
        let toggleButton = wasCompleted ? incompleteButton : completeButton
        XCTAssertTrue(toggleButton.waitForExistence(timeout: 5))
        toggleButton.tap()

        let flippedButton = wasCompleted ? completeButton : incompleteButton
        XCTAssertTrue(flippedButton.waitForExistence(timeout: 5))

        app.tabBars.buttons["Progress"].tap()
        XCTAssertTrue(app.staticTexts["Daily completion"].waitForExistence(timeout: 5))

        app.tabBars.buttons["Settings"].tap()
        XCTAssertTrue(app.staticTexts["Appearance"].waitForExistence(timeout: 5))
    }
}