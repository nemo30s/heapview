add_library(hv_string_view examples/calls.cpp)
# Includes are repository-relative, such as "content/ds/string-view/impl.hpp".
target_include_directories(hv_string_view PUBLIC "${PROJECT_SOURCE_DIR}")
target_link_libraries(hv_string_view PUBLIC hv::trace hv::calls)

if(BUILD_TESTING AND NOT EMSCRIPTEN)
    add_executable(hv_string_view_tests tests/string_view_test.cpp)
    target_link_libraries(hv_string_view_tests PRIVATE hv_string_view Catch2::Catch2WithMain)
    # The snapshot test finds its file through a repository-relative source path.
    catch_discover_tests(hv_string_view_tests WORKING_DIRECTORY "${PROJECT_SOURCE_DIR}")
endif()
